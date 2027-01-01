/*
 * 連絡の操作と決まり（3 つ目の PR）。Store に足す。
 * 決まり：announcement.md 2 章・5 章
 * 本番ではサーバーと RLS が確かめる決まり（だれが送れるか・既読の状況を見られるか など）も、ここで確かめる。
 */
;(function (root) {
  'use strict'

  const S = root.Store
  const { md, startOfDay, addDays } = root.U

  const db = () => S.db()
  const nowIso = () => new Date().toISOString()
  const byKana = (a, b) => a.name_kana.localeCompare(b.name_kana, 'ja')
  /** 見た目の 1 文字を 1 と数える（絵文字も 1 文字。06_api_conventions.md 4 章） */
  function charCount(s) {
    const text = String(s || '')
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      return [...new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(text)].length
    }
    return Array.from(text).length
  }

  // ---- 予定の印（announcement.md 5.9） ----
  const ACTION_LABELS = {
    UPDATE: '📅 予定の変更',
    CANCEL: '✖ 中止',
    UNCANCEL: '↩ 中止の取り消し',
    RAIN: '☂ 雨天',
    NORMAL: '☀ 通常時',
    PARTICIPANTS: '👥 参加者へ',
  }
  /** 予定の変更の連絡（自動で作った文なので、題名・本文は直せない）。参加者への連絡は含めない */
  const isEventChange = (a) => !!a.event_id && a.event_action !== 'PARTICIPANTS'

  // ---- だれが何をできるか（announcement.md 2 章） ----
  /** 送れる宛先：指導者は自分が指導者の部門、事務局は全体と全部門（null は全体） */
  const sendableScopes = (u) => S.creatableScopes(u)
  const canSendTo = (u, deptId) => sendableScopes(u).includes(deptId)
  /**
   * 既読の状況を見る・再通知する：事務局と、部門の連絡ならその部門の指導者（送った人に限らない）。
   * 閉鎖した部門の連絡は、宛先の人がもう開けないので数えない（announcement.md 5.11）
   */
  const canSeeReadStatus = (u, a) =>
    !S.isClosedDept(a.department_id) &&
    (S.isOffice(u) || (a.department_id != null && S.hasRole(u, 'COACH', a.department_id)))
  /** 部門の閉鎖の連絡か（閉鎖の処理の中で、閉鎖と同じ日時で作る） */
  const isClosingNotice = (a) =>
    S.isClosedDept(a.department_id) && S.department(a.department_id).closed_at === a.created_at
  /** 直す：送った人で、今もその連絡を送れる人 */
  const canEdit = (u, a) => a.sender_id === u.id && canSendTo(u, a.department_id)
  /** 写真を消す：送った人（直すとき）と、事務局（ほかの人の連絡も）。閉鎖した部門の連絡は消せない */
  const canDeleteImage = (u, a) =>
    !S.isClosedDept(a.department_id) && (S.isOffice(u) || canEdit(u, a))

  /** 送った人の名前：「鈴木 一郎（指導者）」。やめた人は「（退会した人）」 */
  function senderLabel(a) {
    const p = S.user(a.sender_id)
    if (!p || p.deleted_at) return '（退会した人）'
    if (S.isOffice(p)) return `${p.name}（事務局）`
    if (a.department_id != null && S.hasRole(p, 'COACH', a.department_id))
      return `${p.name}（指導者）`
    return p.name
  }
  /** 既読の状況に出すロール：部門の連絡はその部門でのロール、全体連絡は大まかなロール */
  function roleLabel(p, deptId) {
    const label = { COACH: '指導者', GUARDIAN: '保護者', STUDENT: '生徒' }
    if (deptId != null) {
      const roles = S.deptRoles(p).get(deptId) || new Set()
      const list = ['COACH', 'GUARDIAN', 'STUDENT'].filter((r) => roles.has(r)).map((r) => label[r])
      if (list.length) return list.join('・')
    }
    if (S.isOffice(p)) return '事務局'
    if (S.hasRole(p, 'COACH')) return '指導者'
    if (S.isChild(p)) return S.showsScope(p) ? '生徒' : '会員（子ども）'
    if (S.hasRole(p, 'GUARDIAN')) return '保護者'
    return '会員'
  }

  // ---- 一覧（announcement.md 5.9） ----
  /**
   * filter：'' すべて / 'unread' 自分が宛先で読んでいないもの / 'mine' 自分が送ったもの
   * 読んでいない緊急連絡は、一覧の上にまとめて出すので、ここからは外す（filter が mine のときを除く）
   */
  function listAnnouncements(u, scope, filter) {
    const ids = S.scopeDeptIds(u, scope)
    return db()
      .announcements.filter((a) => ids.includes(a.department_id) && S.canSeeAnnouncement(u, a))
      .filter((a) => {
        const r = S.myRecipient(u, a.id)
        const unread = r && !r.read_at
        if (S.isClosedDept(a.department_id)) return true // 記録は、送った人・既読に関係なく全部出す
        if (filter === 'mine') return a.sender_id === u.id
        if (a.is_urgent && unread) return false
        if (filter === 'unread') return unread
        return true
      })
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  }
  /** 自分が宛先で読んでいない緊急連絡（範囲に関係なく） */
  const urgentUnread = (u) => S.unreadAnnouncements(u).filter((a) => a.is_urgent)

  // ---- 写真（announcement.md 5.8） ----
  const images = (a) =>
    db()
      .announcement_images.filter((i) => i.announcement_id === a.id && !i.deleted_at)
      .sort((x, y) => x.sort_order - y.sort_order)

  // ---- 既読（announcement.md 5.4・5.5） ----
  /** 詳細を開いたら既読にする。宛先でなければ何もしない。2 回目からは日時を変えない */
  function markRead(u, a) {
    const r = S.myRecipient(u, a.id)
    if (!r || r.read_at) return false
    r.read_at = nowIso()
    S.save()
    return true
  }

  /**
   * 既読の状況：今もその連絡を見られる宛先の人だけを数える。
   * 読んでいない子には、その連絡を読んだ保護者の名前を添える（その子には再通知しない）
   */
  function readStatus(a) {
    const rows = []
    let gone = 0
    for (const r of S.recipientRows(a.id)) {
      const p = S.user(r.user_id)
      if (!p || p.deleted_at || !S.canSeeAnnouncement(p, a)) {
        gone++
        continue
      }
      rows.push({ user: p, read_at: r.read_at })
    }
    const readIds = new Set(rows.filter((x) => x.read_at).map((x) => x.user.id))
    for (const x of rows) {
      x.role = roleLabel(x.user, a.department_id)
      x.guardiansRead =
        !x.read_at && S.isChild(x.user) ? S.guardians(x.user).filter((g) => readIds.has(g.id)) : []
    }
    rows.sort((x, y) => byKana(x.user, y.user))
    const read = rows.filter((x) => x.read_at)
    const unread = rows.filter((x) => !x.read_at)
    const targets = unread.filter((x) => !x.guardiansRead.length)
    return {
      read,
      unread,
      targets,
      guardianCovered: unread.length - targets.length,
      total: rows.length,
      gone,
    }
  }

  // ---- 再通知（announcement.md 5.6） ----
  /** 読み込んだときの回数（seenCount）と今の回数が違えば、ほかの人が先に再通知している */
  function renotify(a, u, seenCount) {
    if (!canSeeReadStatus(u, a)) return { error: 'FORBIDDEN' }
    if (seenCount !== a.renotify_count) return { error: 'CONFLICT' }
    const st = readStatus(a)
    if (!st.targets.length) return { error: 'NO_UNREAD' }
    a.renotify_count += 1
    a.last_renotified_at = nowIso()
    // 再通知は別の操作なので、別の印で作る（notification.md 5.3）
    S.notifyAnnouncement(
      { ...a, title: `（再通知）${a.title}` },
      st.targets.map((x) => x.user.id),
      `announcement-renotify:${a.id}:${a.renotify_count}`,
    )
    S.save()
    return { sent: st.targets.length, count: a.renotify_count }
  }

  // ---- 送る・直す（announcement.md 5.1・5.7） ----
  function validate(f, opts = {}) {
    const err = {}
    if (!opts.editing && !opts.participants && f.department_id === undefined)
      err.scope = '宛先を選んでください'
    if (!opts.eventChange) {
      const t = charCount(f.title)
      if (!t || t > 100 || /\n/.test(f.title)) err.title = '題名を 100 文字以内で入力してください'
      const b = charCount(f.body)
      if (!b || b > 2000) err.body = '本文を 2000 文字以内で入力してください'
    }
    return err
  }

  function send(f, u) {
    if (!canSendTo(u, f.department_id)) return null
    const a = S.createAnnouncement({
      department_id: f.department_id,
      sender: u,
      title: f.title,
      body: f.body,
      is_urgent: f.is_urgent,
    })
    S.save()
    return a
  }

  /**
   * 直す。送った人は題名・本文・写真、事務局（送った人でない）は写真を消すことだけ。
   * 予定の変更の連絡は写真だけ。題名・本文・写真のどれかを送った人が直したら、直した日時を入れる
   */
  function edit(a, f, u) {
    const sender = canEdit(u, a)
    if (!sender && !canDeleteImage(u, a)) return false
    let changed = false
    if (sender && !isEventChange(a)) {
      if (f.title !== a.title || f.body !== a.body) changed = true
      a.title = f.title
      a.body = f.body
    }
    for (const id of f.deleteImageIds || []) {
      const img = db().announcement_images.find((i) => i.id === id && i.announcement_id === a.id)
      if (img && !img.deleted_at) {
        img.deleted_at = nowIso()
        img.deleted_by = u.id
        if (sender) changed = true
      }
    }
    if (changed) a.edited_at = nowIso()
    S.save()
    return changed
  }

  /** 1 枚の写真を消す（事務局の「この写真を消す」）。送った人でなければ直した印は付けない */
  function deleteImage(a, imageId, u) {
    if (!canDeleteImage(u, a)) return false
    return edit(a, { title: a.title, body: a.body, deleteImageIds: [imageId] }, u) || true
  }

  // ---- 予定の参加者への連絡（announcement.md 5.13） ----
  /** 送れる期間：中止でなく、終わりの日の 23:59 まで。部門の予定はその部門の指導者と事務局、全体の予定は事務局 */
  function canContactParticipants(u, ev, now) {
    if (!S.canManageEvent(u, ev) || ev.canceled_at) return false
    if (S.isClosedDept(ev.department_id)) return false
    return (now || new Date()) < addDays(startOfDay(ev.ends_at), 1)
  }

  /**
   * 宛先の一覧（プレビュー）。出欠を取る予定は、出席と未回答の人と、子ならその保護者。欠席の人は入れない。
   * 出欠を取らない予定は、部門の全員（全体の予定は会員全員）
   */
  function participantPreview(ev, sender) {
    const rows = []
    const people = new Set()
    const guardianIds = new Set()
    if (ev.attendance_required) {
      for (const t of S.attendanceTargets(ev)) {
        const a = S.attendance(ev.id, t.id)
        if (a && a.status === 'ABSENT') continue
        const gs = S.guardians(t).filter((g) => !g.deleted_at && S.canSeeEvent(g, ev))
        rows.push({
          user: t,
          status: a && a.status === 'PRESENT' ? 'PRESENT' : 'NONE',
          guardians: gs,
        })
        people.add(t.id)
        gs.forEach((g) => guardianIds.add(g.id))
      }
      const order = { PRESENT: 0, NONE: 1 }
      rows.sort((x, y) => order[x.status] - order[y.status] || byKana(x.user, y.user))
    } else {
      for (const id of S.recipientIds(ev.department_id, sender.id)) {
        rows.push({ user: S.user(id), status: null, guardians: [] })
        people.add(id)
      }
      rows.sort((x, y) => byKana(x.user, y.user))
    }
    for (const id of people) guardianIds.delete(id) // 本人の行がある人は、保護者として数えない
    const ids = [...new Set([...people, ...guardianIds])].filter((id) => id !== sender.id)
    ids.sort((x, y) => x - y)
    return {
      rows,
      ids,
      peopleCount: [...people].filter((id) => id !== sender.id).length,
      guardianCount: [...guardianIds].filter((id) => id !== sender.id).length,
      version: ids.join(','),
    }
  }

  /** 送る。プレビューを出したあとに宛先が変わっていたら、何も作らずに新しい一覧を返す */
  function sendParticipants(ev, f, u, version) {
    if (!canContactParticipants(u, ev)) return { error: 'EVENT_ENDED' }
    const p = participantPreview(ev, u)
    if (p.version !== version) return { error: 'RECIPIENTS_CHANGED', preview: p }
    const a = S.createAnnouncement({
      department_id: ev.department_id,
      sender: u,
      event_id: ev.id,
      event_action: 'PARTICIPANTS',
      title: f.title,
      body: f.body,
      is_urgent: f.is_urgent,
      recipients: p.ids,
    })
    S.save()
    return { announcement: a }
  }
  const participantTitle = (ev) => `${md(ev.starts_at)} ${ev.title}：お知らせ`

  Object.assign(S, {
    ACTION_LABELS,
    charCount,
    isEventChange,
    sendableScopes,
    canSendTo,
    canSeeReadStatus,
    canEdit,
    canDeleteImage,
    isClosingNotice,
    senderLabel,
    listAnnouncements,
    urgentUnread,
    images,
    markRead,
    readStatus,
    renotify,
    validateAnnouncement: validate,
    sendAnnouncement: send,
    editAnnouncement: edit,
    deleteImage,
    canContactParticipants,
    participantPreview,
    sendParticipants,
    participantTitle,
  })
})(window)
