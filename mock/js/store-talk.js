/*
 * トーク（グループ・個別メッセージ・ユーザー検索・お気に入り）の操作と決まり（5 つ目の PR）。Store に足す。
 * 決まり：message.md 2 章・5 章、通報できるメッセージは report.md 5.2
 * 本番ではサーバーと RLS が確かめる決まり（メンバーでないトークは事務局も読めない など）も、ここで確かめる。
 * 通知はプロトタイプでは届かないので、「だれに通知するか」を返して画面に出し、ベルの一覧に入れる（store-notify.js）。
 */
;(function (root) {
  'use strict'

  const S = root.Store
  const { HOUR } = root.U

  const db = () => S.db()
  const nowIso = () => new Date().toISOString()
  const nextId = (rows) => rows.reduce((m, r) => Math.max(m, r.id || 0), 0) + 1
  const byKana = (a, b) => a.name_kana.localeCompare(b.name_kana, 'ja') || a.id - b.id
  const RETRACT_LIMIT = 24 * HOUR
  const BODY_MAX = 2000
  const FAVORITE_MAX = 100

  // ---- トークを使える人（message.md 5.2） ----
  /**
   * 在籍中で、事務局のロールを持つか、閉鎖していない部門に指導者・保護者として所属する人。
   * 子どものアカウントと、部門なしのクラブ会員（大人）は使わない
   */
  function canTalk(u) {
    if (!u || u.deleted_at || S.isChild(u)) return false
    return S.isOffice(u) || S.hasRole(u, 'COACH') || S.hasRole(u, 'GUARDIAN')
  }
  /** 使えない理由：LEFT_CLUB（クラブをやめた）・NOT_AVAILABLE（トークを使えない）・null（使える） */
  function talkUnavailable(u) {
    if (!u || u.deleted_at) return 'LEFT_CLUB'
    return canTalk(u) ? null : 'NOT_AVAILABLE'
  }
  /** 画面に出す名前。やめた人は「（退会した人）」（user_directory に出ないため。message.md 5.4） */
  const displayName = (id) => {
    const p = S.user(id)
    return p && !p.deleted_at ? p.name : '（退会した人）'
  }
  const displayFamily = (id) => {
    const p = S.user(id)
    return p && !p.deleted_at ? p.family_name : '（退会した人）'
  }

  /**
   * 部門とロールの短い表示：「サッカー・指導者」「事務局」。2 つ以上なら「サッカー・指導者 ほか 1」。
   * 事務局は「事務局」を先に出す（message.md 5.12）。電話番号・メールアドレス・子どもの情報は出さない
   */
  function shortRole(x) {
    const parts = []
    if (S.isOffice(x)) parts.push('事務局')
    const label = { COACH: '指導者', GUARDIAN: '保護者' }
    for (const [deptId, roles] of S.deptRoles(x)) {
      for (const r of ['COACH', 'GUARDIAN'])
        if (roles.has(r)) parts.push(`${S.department(deptId).short}・${label[r]}`)
    }
    if (!parts.length) return ''
    return parts.length > 1 ? `${parts[0]} ほか ${parts.length - 1}` : parts[0]
  }
  /** 全部の部門とロール（メンバー一覧の読み上げなどで使う） */
  function fullRole(x) {
    const parts = []
    if (S.isOffice(x)) parts.push('事務局')
    const label = { COACH: '指導者', GUARDIAN: '保護者' }
    for (const [deptId, roles] of S.deptRoles(x)) {
      for (const r of ['COACH', 'GUARDIAN'])
        if (roles.has(r)) parts.push(`${S.department(deptId).short}・${label[r]}`)
    }
    return parts.join('、')
  }

  // ---- 行を読む ----
  const conversation = (id) => db().conversations.find((c) => c.id === id) || null
  const message = (id) => db().messages.find((m) => m.id === id) || null
  const memberRow = (c, userId) =>
    db().conversation_members.find((r) => r.conversation_id === c.id && r.user_id === userId) ||
    null
  /** 今のメンバーの行（left_at が空） */
  const activeRows = (c) =>
    db().conversation_members.filter((r) => r.conversation_id === c.id && !r.left_at)
  const messageImages = (m) =>
    db()
      .message_images.filter((i) => i.message_id === m.id)
      .sort((a, b) => a.sort_order - b.sort_order)

  // ---- 見られる範囲（message.md 5.3） ----
  /**
   * 開けるトーク：自分がトークを使える人で、メンバー（left_at が空）で、削除されていないもの。
   * **事務局も、メンバーでなければ開けない**（404。あるかどうかも教えない）
   */
  function canOpen(u, c) {
    if (!c || c.deleted_at || !canTalk(u)) return false
    const r = memberRow(c, u.id)
    return !!r && !r.left_at
  }
  /** 読めるメッセージ：入った後のもの（id が joined_after_message_id より大きい）。個別メッセージは最初から全部 */
  function visibleMessages(u, c) {
    if (!canOpen(u, c)) return []
    const r = memberRow(c, u.id)
    const after = c.type === 'GROUP' ? r.joined_after_message_id || 0 : 0
    return db()
      .messages.filter((m) => m.conversation_id === c.id && m.id > after)
      .sort((a, b) => a.id - b.id)
  }
  const isNotice = (m) => m.kind !== 'USER'

  /** 個別メッセージの相手 */
  function peerOf(u, c) {
    if (c.type !== 'DIRECT') return null
    const r = db().conversation_members.find(
      (x) => x.conversation_id === c.id && x.user_id !== u.id,
    )
    return r ? S.user(r.user_id) : null
  }

  // ---- 送れるか（message.md 5.4・UC-MSG-04） ----
  /** 送れない理由：NOT_FOUND・PEER_UNAVAILABLE（details.reason 付き）・null（送れる） */
  function sendBlock(u, c) {
    if (!canOpen(u, c)) return { code: 'NOT_FOUND' }
    if (c.type === 'DIRECT') {
      const reason = talkUnavailable(peerOf(u, c))
      if (reason) return { code: 'PEER_UNAVAILABLE', reason }
    }
    return null
  }

  // ---- 知らせ方（message.md 5.7） ----
  /** 全体の値（SCR-40 の「メッセージ」の知らせ方）。最初は「全部」 */
  function globalMode(u) {
    const row = db().notification_settings.find((s) => s.user_id === u.id && s.type === 'MESSAGE')
    return (row && row.message_mode) || 'ALL'
  }
  /** トークごとの値（空なら全体の値に従う） */
  const ownMode = (u, c) => {
    const r = memberRow(c, u.id)
    return (r && r.notify_mode) || null
  }
  const effectiveMode = (u, c) => ownMode(u, c) || globalMode(u)
  function setMode(u, c, mode) {
    if (!canOpen(u, c)) return { error: 'NOT_FOUND' }
    if (mode != null && !['ALL', 'UNTIL_OPEN', 'OFF'].includes(mode))
      return { error: 'VALIDATION_ERROR' }
    memberRow(c, u.id).notify_mode = mode
    S.save()
    return {}
  }
  const MODE_LABELS = { ALL: '全部', UNTIL_OPEN: '開くまで 1 件', OFF: 'オフ' }

  // ---- 既読と未読（message.md 5.8） ----
  /** 既読の位置（ないときは joined_after_message_id、それもなければ 0） */
  function readPosition(u, c) {
    const r = memberRow(c, u.id)
    if (!r) return 0
    return r.last_read_message_id || r.joined_after_message_id || 0
  }
  /** 未読：既読の位置より新しい、ほかの人のふつうのメッセージ（取り消し・非表示を除く） */
  function unreadCount(u, c) {
    const pos = readPosition(u, c)
    return visibleMessages(u, c).filter(
      (m) => m.id > pos && m.sender_id !== u.id && !isNotice(m) && !m.retracted_at && !m.hidden_at,
    ).length
  }
  /** 下のメニューの「トーク」の数：全部のトークの未読の合計（「オフ」のトークも数える） */
  const totalUnread = (u) =>
    canTalk(u) ? myConversations(u).reduce((n, c) => n + unreadCount(u, c), 0) : 0
  /** いちばん新しいメッセージまで既読にする（前に戻さない） */
  function markTalkRead(u, c) {
    const list = visibleMessages(u, c)
    if (!list.length) return
    const r = memberRow(c, u.id)
    const last = list[list.length - 1].id
    if (!r.last_read_message_id || r.last_read_message_id < last) {
      r.last_read_message_id = last
      S.save()
    }
  }

  // ---- トーク一覧（message.md 5.11） ----
  /** 自分がメンバーで、削除されていず、メッセージ（お知らせを含む）が 1 件以上あるトーク。新しい順 */
  function myConversations(u) {
    if (!canTalk(u)) return []
    return db()
      .conversations.filter((c) => canOpen(u, c) && visibleMessages(u, c).length)
      .sort((a, b) => new Date(b.last_message_at) - new Date(a.last_message_at) || b.id - a.id)
  }
  /** 見出し：グループ名か相手の名前 */
  function titleOf(u, c) {
    if (c.type === 'GROUP') return c.name
    const p = peerOf(u, c)
    return p ? displayName(p.id) : '（退会した人）'
  }
  const clip = (text, n) => {
    const chars = Array.from(text)
    return chars.length > n ? `${chars.slice(0, n).join('')}…` : text
  }
  /** 1 つのメッセージの短い文（写真だけなら「📷 写真」・取り消し・非表示・お知らせ） */
  function messageLine(m) {
    if (isNotice(m)) return m.body
    if (m.retracted_at) return 'メッセージを取り消しました'
    if (m.hidden_at) return '非表示のメッセージ'
    const text = (m.body || '').replace(/\s+/g, ' ').trim()
    return text || '📷 写真'
  }
  /** 一覧の最初の文：いちばん新しいメッセージの初めの 40 文字。グループでは送った人の姓を付ける */
  function lastLine(u, c) {
    const list = visibleMessages(u, c)
    const m = list[list.length - 1]
    if (!m) return ''
    const line = clip(messageLine(m), 40)
    if (c.type === 'GROUP' && !isNotice(m) && !m.retracted_at && !m.hidden_at)
      return `${m.sender_id === u.id ? '自分' : displayFamily(m.sender_id)}：${line}`
    return line
  }
  const lastMessageAt = (u, c) => {
    const list = visibleMessages(u, c)
    return list.length ? list[list.length - 1].created_at : c.last_message_at
  }

  // ---- メンバー一覧（message.md 5.9） ----
  /** ふりがな順。トークを使えなくなった人は印を付けて残す（通知は送らない） */
  const members = (c) =>
    activeRows(c)
      .map((r) => S.user(r.user_id))
      .filter(Boolean)
      .sort(byKana)

  // ---- メッセージを送る（UC-MSG-04・message.md 5.1・5.7） ----
  function validateMessage(f) {
    const fields = {}
    const body = (f.body || '').trim()
    if (!body && !f.photo) fields.body = '本文か写真のどちらかを入れてください'
    else if (Array.from(body).length > BODY_MAX)
      fields.body = `本文を ${BODY_MAX} 文字以内で入力してください`
    return fields
  }
  /**
   * 知らせ方ごとに、通知を作る人を決める（送った人を除くメンバーで、今トークを使える人）。
   * 「開くまで 1 件」は、今の既読の位置でまだ通知を作っていないときだけ 1 件
   */
  function notifyTargets(c, sender) {
    const result = { notified: [], silent: [] }
    for (const x of members(c)) {
      if (x.id === sender.id || !canTalk(x)) continue
      const mode = effectiveMode(x, c)
      if (mode === 'OFF') {
        result.silent.push(x)
        continue
      }
      if (mode === 'UNTIL_OPEN') {
        // 今の既読の位置で、もう 1 件作っていれば、開くまでは作らない（オフの間に届いた未読があっても 1 件は作る）
        const key = `message-unread:${c.id}:${readPosition(x, c)}`
        const pending = db().notifications.some((n) => n.user_id === x.id && n.source_key === key)
        if (pending) {
          result.silent.push(x)
          continue
        }
      }
      result.notified.push(x)
    }
    return result
  }
  function sendMessage(u, c, f) {
    const block = sendBlock(u, c)
    if (block) return { error: block.code, reason: block.reason }
    const fields = validateMessage(f)
    if (Object.keys(fields).length) return { error: 'VALIDATION_ERROR', fields }
    const now = nowIso()
    const m = {
      id: nextId(db().messages),
      conversation_id: c.id,
      sender_id: u.id,
      kind: 'USER', // 画面からは受け取らない（送る関数が決める）
      body: (f.body || '').trim(),
      created_at: now,
      retracted_at: null,
      hidden_at: null,
    }
    db().messages.push(m)
    if (f.photo)
      db().message_images.push({
        id: nextId(db().message_images),
        message_id: m.id,
        label: '見本の写真',
        sort_order: 0,
      })
    c.last_message_at = now
    memberRow(c, u.id).last_read_message_id = m.id // 自分が送った分まで既読
    const targets = notifyTargets(c, u)
    notifyMessage(c, u, targets.notified)
    S.save()
    return { message: m, ...targets }
  }

  /**
   * ベルの一覧に入れる（本文は入れない）。「全部」「開くまで 1 件」とも、既読の位置ごとに 1 件にまとめる
   * （開くまで、2 通目からはベルの行を増やさない。message.md 5.7）。「全部」の人には、本番では 2 通目からも
   * メール・Web Push の送る先だけを足して鳴らす。「オフ」の人と、「開くまで 1 件」でもう通知がある人は、notifyTargets で外れている
   */
  function notifyMessage(c, sender, people) {
    for (const x of people) {
      S.notify({
        type: 'MESSAGE',
        key: `message-unread:${c.id}:${readPosition(x, c)}`,
        userIds: [x.id],
        title: S.messageTitle(c, sender),
        body: '',
        link: `/talk/${c.id}`,
        noSave: true,
      })
    }
  }

  // ---- 取り消す（message.md 5.5） ----
  /** 取り消せない理由：送った人だけ・ふつうのメッセージだけ・24 時間以内・まだ取り消し・非表示でない */
  function retractBlock(u, c, m, now) {
    if (!canOpen(u, c) || m.conversation_id !== c.id) return 'NOT_FOUND'
    if (m.sender_id !== u.id || isNotice(m)) return 'FORBIDDEN'
    if (m.retracted_at) return 'ALREADY_RETRACTED'
    if (m.hidden_at) return 'MESSAGE_HIDDEN'
    if ((now || new Date()) - new Date(m.created_at) > RETRACT_LIMIT) return 'RETRACT_EXPIRED'
    return null
  }
  const canRetract = (u, c, m, now) => !retractBlock(u, c, m, now)
  function retract(u, c, m) {
    const block = retractBlock(u, c, m)
    if (block) return { error: block }
    m.retracted_at = nowIso() // 本文・写真の行は消さない（通報されていれば事務局が見られる）
    S.save()
    return {}
  }

  // ---- 通報する（report.md 5.2。通報への対応は store-moderation.js） ----
  const reportedByMe = (u, m) =>
    db().reports.some((r) => r.message_id === m.id && r.reporter_id === u.id)
  function reportBlock(u, c, m) {
    if (!canOpen(u, c) || m.conversation_id !== c.id) return 'NOT_FOUND'
    if (!visibleMessages(u, c).includes(m)) return 'NOT_FOUND' // 入る前のメッセージ
    if (m.sender_id === u.id || isNotice(m)) return 'CANNOT_REPORT'
    if (m.retracted_at) return 'ALREADY_RETRACTED'
    if (m.hidden_at) return 'MESSAGE_HIDDEN'
    if (reportedByMe(u, m)) return 'ALREADY_REPORTED'
    return null
  }
  const canReport = (u, c, m) => !reportBlock(u, c, m)
  const REPORT_REASONS = { HARASSMENT: '嫌がらせ', PRIVACY: '個人情報', OTHER: 'その他' }
  function report(u, c, m, f) {
    const block = reportBlock(u, c, m)
    if (block) return { error: block }
    const fields = {}
    if (!REPORT_REASONS[f.reason]) fields.reason = '理由を選んでください'
    const comment = (f.comment || '').trim()
    if (f.reason === 'OTHER' && !comment)
      fields.comment = '「その他」のときは、ひとことを入れてください'
    else if (Array.from(comment).length > 500)
      fields.comment = 'ひとことを 500 文字以内で入力してください'
    if (Object.keys(fields).length) return { error: 'VALIDATION_ERROR', fields }
    const r = memberRow(c, u.id)
    const now = nowIso()
    db().reports.push({
      id: nextId(db().reports),
      message_id: m.id,
      reporter_id: u.id,
      reason: f.reason,
      comment,
      status: 'OPEN',
      // 前の端：通報した人がそのとき見られた範囲（report.md 5.3）
      context_from_message_id: c.type === 'GROUP' ? r.joined_after_message_id || 0 : 0,
      created_at: now,
      updated_at: now,
    })
    const rep = db().reports[db().reports.length - 1]
    // 事務局に知らせる（通報された本人を除く。中身は入れない。report.md 5.7）
    S.notify({
      type: 'REPORT',
      key: `report:${rep.id}`,
      userIds: S.reportTargets(m).filter((id) => id !== u.id),
      title: 'メッセージの通報がありました',
      body: '',
      link: `/admin/reports/${rep.id}`,
      noSave: true,
    })
    S.save()
    return {}
  }

  // ---- 個別メッセージを開く（UC-MSG-03・message.md 5.4） ----
  /** 相手との個別メッセージを開く。なければ作る（同じ 2 人は 1 つだけ。direct_key で守る） */
  function openDirect(u, peerId) {
    if (!canTalk(u)) return { error: 'FORBIDDEN' }
    if (peerId === u.id) return { error: 'VALIDATION_ERROR' }
    const peer = S.user(peerId)
    const key = `${Math.min(u.id, peerId)}_${Math.max(u.id, peerId)}`
    const found = db().conversations.find((c) => c.direct_key === key)
    if (found) return { conversation: found }
    if (!canTalk(peer)) return { error: 'NOT_FOUND' } // 使えない人とは始められない（あるトークは読める）
    const now = nowIso()
    const c = {
      id: nextId(db().conversations),
      type: 'DIRECT',
      name: null,
      direct_key: key,
      created_by: u.id,
      created_at: now,
      last_message_at: now,
      deleted_at: null,
    }
    db().conversations.push(c)
    for (const id of [u.id, peerId])
      db().conversation_members.push({
        conversation_id: c.id,
        user_id: id,
        joined_at: now,
        joined_after_message_id: 0,
        last_read_message_id: null,
        left_at: null,
        notify_mode: null,
      })
    S.save()
    return { conversation: c, created: true }
  }

  // ---- ユーザー検索（message.md 5.12） ----
  /** カタカナをひらがなに直し、空白を除く */
  const normalize = (s) =>
    String(s || '')
      .replace(/[\s\u3000]/g, '')
      .replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
  /** 名前・ふりがなの部分一致。トークを使える人だけ、自分は出さない。ふりがな順に 10 件まで */
  function searchUsers(u, q) {
    const key = normalize(q)
    if (!key || Array.from(key).length > 20) return { error: 'VALIDATION_ERROR', users: [] }
    const hits = db()
      .users.filter((x) => x.id !== u.id && canTalk(x))
      .filter((x) => normalize(x.name).includes(key) || normalize(x.name_kana).includes(key))
      .sort(byKana)
    return { users: hits.slice(0, 10), hasMore: hits.length > 10 }
  }

  // ---- お気に入り（message.md 5.14） ----
  const favoriteRows = (u) => db().favorites.filter((f) => f.user_id === u.id)
  const isFavorite = (u, x) => favoriteRows(u).some((f) => f.favorite_user_id === x.id)
  /** ふりがな順。トークを使えなくなった人・やめた人は出さない（行は残す） */
  const favorites = (u) =>
    favoriteRows(u)
      .map((f) => S.user(f.favorite_user_id))
      .filter((x) => canTalk(x))
      .sort(byKana)
  function addFavorite(u, x) {
    if (!x || x.id === u.id) return { error: 'VALIDATION_ERROR' }
    if (!canTalk(x)) return { error: 'NOT_FOUND' }
    if (isFavorite(u, x)) return {} // もう入っていれば何もしない
    if (favoriteRows(u).length >= FAVORITE_MAX) return { error: 'FAVORITE_LIMIT' }
    db().favorites.push({ user_id: u.id, favorite_user_id: x.id, created_at: nowIso() })
    S.save()
    return {}
  }
  function removeFavorite(u, x) {
    db().favorites = db().favorites.filter(
      (f) => !(f.user_id === u.id && f.favorite_user_id === x.id),
    )
    S.save()
    return {}
  }

  // ---- デモ用：ほかのメンバーから返事が届く（本番にはない。5 秒ごとの確かめを試すため） ----
  const DEMO_REPLIES = [
    '了解しました。',
    'ありがとうございます！',
    '確認して、また連絡します。',
    '承知しました。よろしくお願いします。',
  ]
  function demoReply(u, c) {
    if (!canOpen(u, c)) return null
    const others = members(c).filter((x) => x.id !== u.id && canTalk(x))
    if (!others.length) return null
    const sender = others[db().messages.length % others.length]
    const now = nowIso()
    const m = {
      id: nextId(db().messages),
      conversation_id: c.id,
      sender_id: sender.id,
      kind: 'USER',
      body: DEMO_REPLIES[db().messages.length % DEMO_REPLIES.length],
      created_at: now,
      retracted_at: null,
      hidden_at: null,
    }
    db().messages.push(m)
    c.last_message_at = now
    memberRow(c, sender.id).last_read_message_id = m.id
    notifyMessage(c, sender, notifyTargets(c, sender).notified)
    S.save()
    return m
  }

  Object.assign(S, {
    canTalk,
    talkUnavailable,
    displayName,
    shortRole,
    fullRole,
    conversation,
    message,
    memberRow,
    messageImages,
    canOpen,
    visibleMessages,
    isNotice,
    peerOf,
    sendBlock,
    globalMode,
    ownMode,
    effectiveMode,
    setMode,
    MODE_LABELS,
    unreadCount,
    totalUnread,
    markTalkRead,
    myConversations,
    titleOf,
    messageLine,
    lastLine,
    lastMessageAt,
    members,
    validateMessage,
    sendMessage,
    retractBlock,
    canRetract,
    retract,
    reportedByMe,
    reportBlock,
    canReport,
    REPORT_REASONS,
    report,
    openDirect,
    normalizeKana: normalize,
    searchUsers,
    isFavorite,
    favorites,
    addFavorite,
    removeFavorite,
    demoReply,
  })
})(window)
