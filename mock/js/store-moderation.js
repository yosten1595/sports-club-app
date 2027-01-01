/*
 * トークの管理（事務局）の操作と決まり（6 つ目の 3 回目の PR）。Store に足す。
 *   グループの管理（SCR-56）・通報への対応（SCR-57・58）・送れなかった通知（SCR-60）
 * 決まり：message.md 5.6・5.9・5.13、report.md 2 章・5 章、notification.md 5.7
 * どの操作も、できないときは API のエラーのコードと同じ名前で返す（{ error: 'NOT_A_MEMBER' } など）。
 * 事務局も、メンバーでないトークは読めない。読めるのは、通報されたメッセージの前後の範囲（reportContext）だけ。
 */
;(function (root) {
  'use strict'

  const S = root.Store
  const { HOUR, MIN } = root.U

  const db = () => S.db()
  const nowIso = () => new Date().toISOString()
  const nextId = (rows) => rows.reduce((m, r) => Math.max(m, r.id || 0), 0) + 1
  const byKana = (a, b) => a.name_kana.localeCompare(b.name_kana, 'ja') || a.id - b.id
  const CONTEXT = 5 // 前後に出すふつうのメッセージの数（report.md 5.3）
  const GROUP_NAME_MAX = 30
  const NOTE_MAX = 500

  // =====================================================================
  // グループの管理（SCR-56・message.md 5.13）
  // =====================================================================
  /** 削除していないグループを、作った日の新しい順に */
  const groups = () =>
    db()
      .conversations.filter((c) => c.type === 'GROUP' && !c.deleted_at)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id)
  /** 1 つのグループ。個別メッセージ・削除したグループは、ないものとして扱う（404） */
  const group = (id) => groups().find((c) => c.id === id) || null
  const isMember = (c, userId) => {
    const r = S.memberRow(c, userId)
    return !!r && !r.left_at
  }
  const messagesOf = (c) =>
    db()
      .messages.filter((m) => m.conversation_id === c.id)
      .sort((a, b) => a.id - b.id)

  /** お知らせを 1 行入れる（文はそのときの名前で作る。message.md 5.6） */
  function addNotice(c, u, kind, body, at) {
    const m = {
      id: nextId(db().messages),
      conversation_id: c.id,
      sender_id: u.id,
      kind,
      body,
      created_at: at,
      retracted_at: null,
      hidden_at: null,
      hidden_by: null,
    }
    db().messages.push(m)
    c.last_message_at = at
    return m
  }
  /** 「〇〇さん、〇〇さん」。4 人以上は「〇〇さん、〇〇さん ほか 3 人」 */
  function joinedNames(people) {
    const names = people.map((p) => `${p.name}さん`)
    return names.length > 3
      ? `${names.slice(0, 2).join('、')} ほか ${names.length - 2} 人`
      : names.join('、')
  }
  /** メンバーの行を作る。前に外されていたら同じ行を直す（入り直した後のメッセージだけ見られる。message.md 5.9） */
  function join(c, p, at, after) {
    let r = S.memberRow(c, p.id)
    if (!r) {
      r = { conversation_id: c.id, user_id: p.id, notify_mode: null }
      db().conversation_members.push(r)
    }
    Object.assign(r, {
      joined_at: at,
      joined_after_message_id: after,
      last_read_message_id: null,
      left_at: null,
    })
  }
  /** 「〇〇に入りました」の通知。作った・追加した本人と、知らせ方が「オフ」の人には作らない（message.md 5.7） */
  function notifyJoined(u, c, people, notice) {
    const to = people.filter((p) => p.id !== u.id && S.effectiveMode(p, c) !== 'OFF')
    S.notify({
      type: 'MESSAGE',
      key: `group-join:${notice.id}`,
      userIds: to.map((p) => p.id),
      title: `${c.name}に入りました`,
      body: '',
      link: `/talk/${c.id}`,
      noSave: true,
    })
    return to
  }

  function checkGroupName(raw) {
    const name = String(raw || '').trim()
    if (!name || /[\r\n]/.test(name) || Array.from(name).length > GROUP_NAME_MAX)
      return { error: `グループの名前を ${GROUP_NAME_MAX} 文字以内で入力してください` }
    return { name }
  }
  /** 選んだ ID を人に直す。トークを使えない人が 1 人でもいれば invalid */
  function pickedPeople(ids) {
    const people = [...new Set(ids)].map((id) => S.user(id))
    return { people, invalid: people.some((p) => !S.canTalk(p)) }
  }
  function memberError(ids) {
    if (!ids.length) return 'メンバーを 1 人以上選んでください'
    return pickedPeople(ids).invalid ? '選べない人が入っています' : null
  }

  function createGroup(u, f) {
    if (!S.isOffice(u)) return { error: 'FORBIDDEN' }
    const fields = {}
    const n = checkGroupName(f.name)
    if (n.error) fields.name = n.error
    const bad = memberError(f.memberIds)
    if (bad) fields.members = bad
    if (Object.keys(fields).length) return { error: 'VALIDATION_ERROR', fields }
    const now = nowIso()
    const c = {
      id: nextId(db().conversations),
      type: 'GROUP',
      name: n.name,
      direct_key: null,
      created_by: u.id,
      created_at: now,
      updated_at: now,
      last_message_at: now,
      deleted_at: null,
    }
    db().conversations.push(c)
    const { people } = pickedPeople(f.memberIds)
    for (const p of people) join(c, p, now, 0)
    const notice = addNotice(c, u, 'GROUP_CREATED', `${u.name}さんがグループを作りました`, now)
    const notified = notifyJoined(u, c, people, notice)
    S.save()
    return { group: c, notified }
  }

  /** 追加する。もうメンバーの人は飛ばす。お知らせは何人でも 1 行 */
  function addGroupMembers(u, c, ids) {
    if (!S.isOffice(u)) return { error: 'FORBIDDEN' }
    if (!group(c.id)) return { error: 'NOT_FOUND' }
    const bad = memberError(ids)
    if (bad) return { error: 'VALIDATION_ERROR', fields: { members: bad } }
    const people = pickedPeople(ids).people.filter((p) => !isMember(c, p.id))
    if (!people.length) return { added: [], notified: [] }
    const now = nowIso()
    // 入った時点の最後のメッセージを、お知らせの前にする（自分が入ったお知らせは見える）
    const list = messagesOf(c)
    const after = list.length ? list[list.length - 1].id : 0
    for (const p of people) join(c, p, now, after)
    const notice = addNotice(
      c,
      u,
      'MEMBER_ADDED',
      `${joinedNames(people)}がグループに入りました`,
      now,
    )
    const notified = notifyJoined(u, c, people, notice)
    S.save()
    return { added: people, notified }
  }

  /** 外す処理（SCR-56 と、通報の対応の SCR-58 で同じものを使う）。外された人には通知しない */
  function takeOut(u, c, p) {
    const now = nowIso()
    S.memberRow(c, p.id).left_at = now
    addNotice(c, u, 'MEMBER_REMOVED', `${p.name}さんがグループから外れました`, now)
  }
  function removeGroupMember(u, c, p) {
    if (!S.isOffice(u)) return { error: 'FORBIDDEN' }
    if (!group(c.id)) return { error: 'NOT_FOUND' }
    if (!isMember(c, p.id)) return { error: 'NOT_A_MEMBER' }
    takeOut(u, c, p)
    S.save()
    return {}
  }

  function renameGroup(u, c, f) {
    if (!S.isOffice(u)) return { error: 'FORBIDDEN' }
    if (!group(c.id)) return { error: 'NOT_FOUND' }
    const n = checkGroupName(f.name)
    if (n.error) return { error: 'VALIDATION_ERROR', fields: { name: n.error } }
    if (f.updatedAt !== c.updated_at) return { error: 'CONFLICT' } // ほかの事務局が先に変えた
    if (n.name === c.name) return {} // 同じ名前なら、お知らせも入れない
    const now = nowIso()
    c.name = n.name
    c.updated_at = now
    addNotice(c, u, 'GROUP_RENAMED', `グループの名前を『${n.name}』に変えました`, now)
    S.save()
    return { renamed: true }
  }
  /** 削除の印を付ける。元に戻せない。メンバーには通知しない */
  function deleteGroup(u, c) {
    if (!S.isOffice(u)) return { error: 'FORBIDDEN' }
    if (!group(c.id)) return { error: 'NOT_FOUND' }
    c.deleted_at = nowIso()
    c.deleted_by = u.id
    S.save()
    return {}
  }

  // ---- メンバーの候補（message.md 5.12・5.13） ----
  const talkUsers = () => db().users.filter((x) => S.canTalk(x))
  /** 名前で探す：SCR-32 と同じ決まり。違いは、自分も出すこと。ふりがな順に 10 件まで */
  function groupCandidates(q) {
    const key = S.normalizeKana(q)
    if (!key) return { users: [], hasMore: false }
    const hits = talkUsers()
      .filter(
        (x) => S.normalizeKana(x.name).includes(key) || S.normalizeKana(x.name_kana).includes(key),
      )
      .sort(byKana)
    return { users: hits.slice(0, 10), hasMore: hits.length > 10 }
  }
  /** まとめて選ぶもの：OFFICE（事務局全員）か、「部門の ID:COACH|GUARDIAN|ALL」。閉鎖した部門は出さない */
  function bulkOptions() {
    return [
      { value: 'OFFICE', label: '事務局 全員' },
      ...S.activeDepartments().flatMap((d) => [
        { value: `${d.id}:COACH`, label: `${d.name}の指導者 全員` },
        { value: `${d.id}:GUARDIAN`, label: `${d.name}の保護者 全員` },
        { value: `${d.id}:ALL`, label: `${d.name}の指導者と保護者 全員` },
      ]),
    ]
  }
  function bulkPeople(value) {
    if (value === 'OFFICE')
      return talkUsers()
        .filter((x) => S.isOffice(x))
        .sort(byKana)
    const [id, role] = String(value).split(':')
    const roles = role === 'ALL' ? ['COACH', 'GUARDIAN'] : [role]
    return talkUsers()
      .filter((x) => roles.some((r) => S.hasRole(x, r, Number(id))))
      .sort(byKana)
  }

  // =====================================================================
  // 通報への対応（SCR-57・58・report.md）
  // =====================================================================
  const REPORT_STATUS = { OPEN: '未対応', IN_PROGRESS: '対応中', RESOLVED: '対応済み' }
  const reportedMessage = (r) => S.message(r.message_id)
  /** 見られる通報か：事務局だけ。**自分のメッセージへの通報は、事務局でも見られない**（404） */
  const canSeeReport = (u, r) => S.isOffice(u) && reportedMessage(r).sender_id !== u.id
  /** 一覧（新しい順）。status を付けなければすべて */
  const reports = (u, status) =>
    db()
      .reports.filter((r) => canSeeReport(u, r) && (!status || r.status === status))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id)
  function reportOf(u, id) {
    const r = db().reports.find((x) => x.id === id)
    return r && canSeeReport(u, r) ? r : null
  }
  /** 同じメッセージへの通報（自分を含む。番号の順） */
  const sameMessageReports = (r) =>
    db()
      .reports.filter((x) => x.message_id === r.message_id)
      .sort((a, b) => a.id - b.id)
  const reportConversation = (r) => S.conversation(reportedMessage(r).conversation_id)

  /**
   * 前後の範囲（report.md 5.3）。事務局が、メンバーでないトークを読める、ただ 1 つの入口。
   * - ふつうのメッセージを前後 5 件ずつ（後ろは通報の後に届いた分も）。お知らせは数えず、範囲の中のものを出す
   * - 5 件に足りない側は、端まで（前は、通報した人がそのとき見られた範囲まで）
   * - 取り消したものは、この通報の後に取り消したものだけ中身を出す。前のものは body・images を返さない
   */
  function reportContext(r) {
    const target = reportedMessage(r)
    const list = messagesOf({ id: target.conversation_id }).filter(
      (m) => m.id > (r.context_from_message_id || 0),
    )
    const users = list.filter((m) => !S.isNotice(m))
    const i = users.indexOf(target)
    const first = i >= CONTEXT ? users[i - CONTEXT].id : 0
    const last = users[i + CONTEXT] ? users[i + CONTEXT].id : Infinity
    return list
      .filter((m) => m.id >= first && m.id <= last)
      .map((m) => {
        const afterReport = !!m.retracted_at && new Date(m.retracted_at) > new Date(r.created_at)
        const readable = !m.retracted_at || afterReport
        return {
          id: m.id,
          notice: S.isNotice(m),
          sender_id: m.sender_id,
          created_at: m.created_at,
          readable,
          body: readable ? m.body : null,
          images: readable ? S.messageImages(m) : [],
          isReported: m.id === target.id,
          // 通報されたメッセージの何件前・何件後か（お知らせは数えない）
          offset: S.isNotice(m) ? null : users.indexOf(m) - i,
          hidden: m.hidden_at ? { at: m.hidden_at, by: m.hidden_by } : null,
          retracted: m.retracted_at ? { at: m.retracted_at, afterReport } : null,
        }
      })
  }

  /** 事務局に見せる名前：やめた人も名前を出し、「（退会済み）」を付ける */
  const officeName = (id) => {
    const p = S.user(id)
    return `${p.name}${p.deleted_at ? '（退会済み）' : ''}`
  }

  // ---- 対応の記録（追加だけ。report.md 5.6） ----
  const reportActions = (r) =>
    db()
      .report_actions.filter((a) => a.report_id === r.id)
      .sort((a, b) => a.id - b.id)
  function logAction(u, r, action, o = {}) {
    db().report_actions.push({
      id: nextId(db().report_actions),
      report_id: r.id,
      actor_id: u.id,
      action,
      to_status: o.to || null,
      message_id: o.message || null,
      note: o.note || null,
      created_at: nowIso(),
    })
  }

  /** 状態を変える。初めて「対応済み」にしたときだけ、通報した人に知らせる（report.md 5.4・5.7） */
  function setReportStatus(u, r, status, updatedAt) {
    if (!canSeeReport(u, r)) return { error: 'NOT_FOUND' }
    if (!REPORT_STATUS[status]) return { error: 'VALIDATION_ERROR' }
    if (updatedAt !== r.updated_at) return { error: 'CONFLICT' }
    if (r.status === status) return {} // 同じ状態なら、記録も残さない
    r.status = status
    r.updated_at = nowIso()
    logAction(u, r, 'STATUS_CHANGE', { to: status })
    const notified = status === 'RESOLVED' ? notifyResolved(r) : 0
    S.save()
    return { changed: true, notified: notified > 0 }
  }
  /** 何をしたか（非表示・外した）は書かない。印に時刻を入れないので、何度「対応済み」にしても 1 回だけ */
  const notifyResolved = (r, at) =>
    S.notify({
      type: 'REPORT',
      key: `report-resolved:${r.id}`,
      userIds: [r.reporter_id],
      title: '通報への対応が終わりました',
      body: '事務局が確認し、対応しました。お知らせいただき、ありがとうございました。',
      link: `/talk/${reportConversation(r).id}`,
      noSave: true,
      at,
    })

  /** 非表示にする・戻すことができない理由。範囲の外は 404 */
  function hideBlock(u, r, messageId) {
    if (!canSeeReport(u, r)) return 'NOT_FOUND'
    const m = reportContext(r).find((x) => x.id === messageId)
    if (!m) return 'NOT_FOUND'
    if (reportConversation(r).deleted_at) return 'CONVERSATION_DELETED'
    if (m.notice) return 'CANNOT_HIDE'
    if (m.retracted) return 'ALREADY_RETRACTED'
    return null
  }
  /** hide = true で非表示、false で戻す。もうその状態なら何もしない（記録も残さない） */
  function setHidden(u, r, messageId, hide) {
    const block = hideBlock(u, r, messageId)
    if (block) return { error: block }
    const m = S.message(messageId)
    if (!!m.hidden_at === hide) return {}
    m.hidden_at = hide ? nowIso() : null
    m.hidden_by = hide ? u.id : null
    logAction(u, r, hide ? 'HIDE_MESSAGE' : 'UNHIDE_MESSAGE', { message: m.id })
    S.save()
    return { changed: true }
  }

  /** 通報された人をグループから外せない理由 */
  function removeReportedBlock(u, r) {
    if (!canSeeReport(u, r)) return 'NOT_FOUND'
    const c = reportConversation(r)
    if (c.type !== 'GROUP') return 'NOT_A_GROUP'
    if (c.deleted_at) return 'CONVERSATION_DELETED'
    return isMember(c, reportedMessage(r).sender_id) ? null : 'NOT_A_MEMBER'
  }
  function removeReported(u, r) {
    const block = removeReportedBlock(u, r)
    if (block) return { error: block }
    takeOut(u, reportConversation(r), S.user(reportedMessage(r).sender_id)) // 通報のことは書かない
    logAction(u, r, 'REMOVE_MEMBER')
    S.save()
    return {}
  }

  function addReportNote(u, r, raw) {
    if (!canSeeReport(u, r)) return { error: 'NOT_FOUND' }
    const note = String(raw || '').trim()
    if (!note || Array.from(note).length > NOTE_MAX)
      return {
        error: 'VALIDATION_ERROR',
        fields: { note: `メモを ${NOTE_MAX} 文字以内で入力してください` },
      }
    logAction(u, r, 'NOTE', { note })
    S.save()
    return {}
  }

  // =====================================================================
  // 送れなかった通知（SCR-60・notification.md 5.7）
  // =====================================================================
  const FAILURE_REASONS = {
    TEMPORARY: '一時的に送れませんでした',
    INVALID_ADDRESS: 'メールの宛先に届きませんでした',
    REJECTED: '相手のサービスに断られました',
  }
  const CHANNELS = { EMAIL: 'メール', PUSH: 'Web Push' }
  const isFailure = (d) => d.status === 'FAILED' && !d.resolved_at
  /** 一覧（新しい順）。メッセージの通知は題名を渡さない（だれがだれに送ったかを、事務局にも見せないため） */
  function notificationFailures(u) {
    if (!S.isOffice(u)) return []
    return db()
      .notification_deliveries.filter(isFailure)
      .sort((a, b) => b.id - a.id)
      .map((d) => {
        const n = db().notifications.find((x) => x.id === d.notification_id)
        return {
          id: d.id,
          user: S.user(n.user_id),
          type: n.type,
          title: n.type === 'MESSAGE' ? null : n.title,
          channel: d.channel,
          reason: d.failure_reason,
          last_attempt_at: d.last_attempt_at,
        }
      })
  }
  const failureRow = (id) => db().notification_deliveries.find((d) => d.id === id && isFailure(d))
  /**
   * 送り直す。本番では PENDING に戻して、ワーカーがあとで送る。プロトタイプでは、すぐに結果を決める：
   * 一時的な失敗は送れたことにし、宛先の間違いはまた失敗にする（宛先を直すまで届かないため）
   */
  function retryFailure(u, id) {
    if (!S.isOffice(u)) return { error: 'FORBIDDEN' }
    const d = failureRow(id)
    if (!d) return { error: 'NOT_FAILED' }
    const n = db().notifications.find((x) => x.id === d.notification_id)
    const now = nowIso()
    d.attempts = 1
    d.last_attempt_at = now
    if (S.user(n.user_id).deleted_at)
      d.status = 'SKIPPED' // 宛先の人がやめていたら送らない
    else if (d.failure_reason === 'TEMPORARY') d.status = 'SENT'
    if (d.status === 'SENT') d.sent_at = now
    if (d.status !== 'FAILED') d.failure_reason = null
    S.save()
    return { status: d.status }
  }
  /** 対応済みにする：一覧から外す。送り直しはしない */
  function resolveFailure(u, id) {
    if (!S.isOffice(u)) return { error: 'FORBIDDEN' }
    const d = failureRow(id)
    if (!d) return { error: 'NOT_FAILED' }
    d.resolved_at = nowIso()
    S.save()
    return {}
  }

  // ---- ダミーデータ：対応済みの通報の通知と、送れなかった通知 3 件 ----
  S.onBuild((d, now) => {
    for (const r of d.reports.filter((x) => x.status === 'RESOLVED'))
      notifyResolved(r, r.updated_at)

    const demoIds = new Set(Object.values(d.demo))
    const used = new Set()
    const rows = []
    /** after は、通知を作ってから最後に送るまでの時間 */
    const fail = (type, channel, reason, attempts, after) => {
      const n = d.notifications
        .filter((x) => x.type === type && !demoIds.has(x.user_id) && !used.has(x.user_id))
        .filter((x) => channel !== 'EMAIL' || S.user(x.user_id).email)
        .filter((x) => !S.isOffice(S.user(x.user_id)))
        .filter((x) => now - new Date(x.created_at) > after)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || a.id - b.id)[0]
      if (!n) return
      used.add(n.user_id)
      rows.push({
        notification_id: n.id,
        channel,
        status: 'FAILED',
        attempts,
        last_attempt_at: new Date(new Date(n.created_at).getTime() + after).toISOString(),
        sent_at: null,
        failure_reason: reason,
        resolved_at: null,
        created_at: n.created_at,
      })
    }
    const retried = 8 * HOUR + 36 * MIN // 1 分・5 分・30 分・2 時間・6 時間の 5 回を送り直した後
    fail('MESSAGE', 'PUSH', 'TEMPORARY', 6, retried)
    fail('ANNOUNCEMENT', 'EMAIL', 'INVALID_ADDRESS', 1, MIN)
    fail('FACILITY', 'PUSH', 'TEMPORARY', 6, retried)
    rows
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
      .forEach((x, i) => d.notification_deliveries.push({ id: i + 1, ...x }))
  })

  Object.assign(S, {
    groups,
    group,
    isMember,
    createGroup,
    addGroupMembers,
    removeGroupMember,
    renameGroup,
    deleteGroup,
    groupCandidates,
    bulkOptions,
    bulkPeople,
    REPORT_STATUS,
    reports,
    reportOf,
    reportedMessage,
    reportConversation,
    sameMessageReports,
    reportContext,
    officeName,
    reportActions,
    setReportStatus,
    hideBlock,
    setHidden,
    removeReportedBlock,
    removeReported,
    addReportNote,
    FAILURE_REASONS,
    DELIVERY_CHANNELS: CHANNELS,
    notificationFailures,
    retryFailure,
    resolveFailure,
  })
})(window)
