/*
 * 通知（ベルの一覧）と通知の設定・この端末の Web Push の操作と決まり（6 つ目の 1 回目の PR）。Store に足す。
 * 決まり：notification.md 2 章・5 章、message.md 5.7（知らせ方）
 * プロトタイプでは、メール・Web Push は届かない。ベルの一覧（notifications）に入るところまでを作る。
 * 通知を作るのは、連絡を送る・予定を変えるなどの操作の関数（store-*.js）。ここの notify() を呼ぶ。
 */
;(function (root) {
  'use strict'

  const S = root.Store
  const { DAY, HOUR, md, mdhm, addDays, startOfDay, at } = root.U

  const db = () => S.db()
  const nowIso = () => new Date().toISOString()
  const nextId = (rows) => rows.reduce((m, r) => Math.max(m, r.id || 0), 0) + 1
  const KEEP_DAYS = 90 // ベルの一覧に残す長さ（notification.md 5.8）

  // ---- 通知の種類（notification.md 5.1） ----
  const TYPES = {
    ANNOUNCEMENT: { label: '連絡', icon: '📢' },
    EVENT: { label: '予定', icon: '📅' },
    REMINDER: { label: '出欠の催促', icon: '⏰' },
    QUESTION: { label: '質問・問い合わせ', icon: '❓' },
    ANSWER: { label: '質問への回答', icon: '💬' },
    MESSAGE: { label: 'メッセージ', icon: '✉' },
    FACILITY: { label: '施設', icon: '🏟' },
    REPORT: { label: '通報', icon: '🚩' },
  }
  /** 予定の変更の連絡は、連絡として作るが、通知の種類は「予定」（notification.md 5.1） */
  const EVENT_ACTIONS = ['UPDATE', 'CANCEL', 'UNCANCEL', 'RAIN', 'NORMAL']
  const typeOfAnnouncement = (a) =>
    a.event_action && EVENT_ACTIONS.includes(a.event_action) ? 'EVENT' : 'ANNOUNCEMENT'

  const clip = (text, n) => {
    const chars = Array.from(
      String(text || '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    return chars.length > n ? `${chars.slice(0, n).join('')}…` : chars.join('')
  }

  // ---- 通知を作る（notification.md 5.2・5.3） ----
  /**
   * notify({ type, key, userIds, title, body, link, urgent, at })
   * - 同じ人は 1 人にまとめ、やめた人を外す（操作した本人を外すのは呼ぶ側）
   * - 同じ人・同じ操作の印（key）の通知は 1 件だけ（2 回目は作らない）
   * - 設定でメール・Web Push を止めていても、ベルの一覧には入る
   * 作った件数を返す
   */
  function notify(o) {
    const list = db().notifications
    let made = 0
    for (const id of [...new Set(o.userIds)]) {
      const p = S.user(id)
      if (!p || p.deleted_at) continue
      if (list.some((n) => n.user_id === id && n.source_key === o.key)) continue
      list.push({
        id: nextId(list),
        user_id: id,
        type: o.type,
        source_key: o.key,
        title: clip(o.title, 100),
        body: clip(o.body, 100), // 本文の初めの 100 文字（notification.md 5.5）
        link: o.link,
        is_urgent: !!o.urgent,
        created_at: o.at || nowIso(),
        read_at: o.readAt || null,
      })
      made++
    }
    if (!o.noSave) S.save()
    return made
  }

  /** 連絡を送った（予定の変更の連絡・参加者への連絡・施設の名前を直した連絡を含む） */
  function notifyAnnouncement(a, userIds, key) {
    return notify({
      type: typeOfAnnouncement(a),
      key: key || `announcement:${a.id}`,
      userIds,
      title: a.title,
      body: a.body,
      link: `/announcements/${a.id}`,
      urgent: a.is_urgent,
    })
  }

  // ---- ベルの一覧（notification.md 5.8） ----
  const isKept = (n, now) => (now || new Date()) - new Date(n.created_at) < KEEP_DAYS * DAY
  /** 自分あての通知を新しい順に（90 日より前のものは出さない） */
  const myNotifications = (u, now) =>
    db()
      .notifications.filter((n) => n.user_id === u.id && isKept(n, now))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id)
  const unreadNotificationCount = (u) => myNotifications(u).filter((n) => !n.read_at).length
  /** ほかの人の通知の ID なら、ない通知と同じに扱う（404） */
  const myNotification = (u, id) =>
    db().notifications.find((n) => n.id === id && n.user_id === u.id) || null
  function readNotification(u, id) {
    const n = myNotification(u, id)
    if (!n) return null
    if (!n.read_at) {
      n.read_at = nowIso()
      S.save()
    }
    return n
  }
  /**
   * すべて既読にする。未読の通知が指している連絡も既読にする（ホーム・連絡の一覧の未読とそろえる。
   * notification.md 5.8・announcement.md 5.4）。質問・トークなどは通知だけを既読にする
   */
  function readAllNotifications(u) {
    let changed = 0
    for (const n of myNotifications(u))
      if (!n.read_at) {
        n.read_at = nowIso()
        changed++
        const m = /^\/announcements\/(\d+)$/.exec(n.link)
        const a = m && S.announcement(Number(m[1]))
        if (a && S.canSeeAnnouncement(u, a)) S.markRead(u, a) // 宛先でなければ何もしない
      }
    if (changed) S.save()
    return changed
  }
  /** 関係する画面（予定・連絡・質問・トーク）を開いたら、その画面についての自分の未読の通知も既読にする */
  function readNotificationsAt(u, path) {
    let changed = false
    for (const n of db().notifications)
      if (n.user_id === u.id && !n.read_at && n.link === path) {
        n.read_at = nowIso()
        changed = true
      }
    if (changed) S.save()
  }

  // ---- 通知の設定（notification.md 5.4） ----
  /** 設定の画面に出す種類（ロールで変わる）。子どもは設定を変えられない */
  function settingTypes(u) {
    const coachOrOffice = S.isOffice(u) || S.hasRole(u, 'COACH')
    const talk = S.canTalk(u)
    return Object.keys(TYPES).filter((t) => {
      if (t === 'QUESTION' || t === 'FACILITY') return coachOrOffice
      if (t === 'MESSAGE' || t === 'REPORT') return talk
      return true
    })
  }
  const canChangeSettings = (u) => !S.isChild(u)
  const DEFAULTS = (type) => ({ email: type !== 'MESSAGE', push: true })
  const settingRow = (u, type) =>
    db().notification_settings.find((s) => s.user_id === u.id && s.type === type) || null
  /** メール・Web Push のオン・オフ（行がなければ最初の値） */
  function channelSetting(u, type) {
    const d = DEFAULTS(type)
    const r = settingRow(u, type)
    return {
      email: r && typeof r.email === 'boolean' ? r.email : d.email,
      push: r && typeof r.push === 'boolean' ? r.push : d.push,
    }
  }
  /** 1 つの種類の 1 つの送り方だけを保存する。当てはまらない種類は 400、子どもは 403 */
  function setChannel(u, type, channel, on) {
    if (!canChangeSettings(u)) return { error: 'FORBIDDEN' }
    if (!settingTypes(u).includes(type) || !['email', 'push'].includes(channel))
      return { error: 'VALIDATION_ERROR' }
    if (channel === 'email' && !u.email) return { error: 'VALIDATION_ERROR' }
    let r = settingRow(u, type)
    if (!r) {
      r = { user_id: u.id, type }
      db().notification_settings.push(r)
    }
    r[channel] = !!on
    S.save()
    return {}
  }
  /** メッセージの全体の知らせ方（ALL・UNTIL_OPEN・OFF）。トークごとの値は store-talk.js */
  function setMessageMode(u, mode) {
    if (!canChangeSettings(u) || !S.canTalk(u)) return { error: 'FORBIDDEN' }
    if (!['ALL', 'UNTIL_OPEN', 'OFF'].includes(mode)) return { error: 'VALIDATION_ERROR' }
    let r = settingRow(u, 'MESSAGE')
    if (!r) {
      r = { user_id: u.id, type: 'MESSAGE' }
      db().notification_settings.push(r)
    }
    r.message_mode = mode
    S.save()
    return {}
  }

  // ---- この端末の Web Push（notification.md 5.6） ----
  // 端末の状態は、本番ではブラウザが決める。プロトタイプでは「（デモ）この端末」で選ぶ。
  const DEVICE_KEY = 'sports-club-mock-device'
  const ENDPOINT = 'mock-this-device' // この端末の宛先（本番ではブラウザが作る）
  const DEVICES = {
    browser: 'パソコン・Android のブラウザ',
    iphone: 'iPhone（ホーム画面に追加していない）',
    'iphone-home': 'iPhone（ホーム画面に追加して開いた）',
    denied: 'ブラウザで通知を拒否した',
  }
  const deviceKind = () => {
    const v = localStorage.getItem(DEVICE_KEY)
    return DEVICES[v] ? v : 'browser'
  }
  const setDeviceKind = (v) => localStorage.setItem(DEVICE_KEY, DEVICES[v] ? v : 'browser')
  /** オンにできない理由：IOS_NOT_INSTALLED（ホーム画面に追加していない）・DENIED（拒否した）・null */
  function pushBlock() {
    const k = deviceKind()
    if (k === 'iphone') return 'IOS_NOT_INSTALLED'
    if (k === 'denied') return 'DENIED'
    return null
  }
  const thisDevice = () => db().push_subscriptions.find((s) => s.endpoint === ENDPOINT) || null
  /** この端末で、この人あての通知を受け取っているか（ほかの人の登録なら受け取っていない） */
  const pushOnHere = (u) => {
    const s = thisDevice()
    return !!s && s.user_id === u.id && !pushBlock()
  }
  /** オンにする：同じ宛先がほかの人の登録として残っていたら、今の人に付け替える */
  function enablePush(u) {
    const block = pushBlock()
    if (block) return { error: block }
    const s = thisDevice()
    if (s) {
      s.user_id = u.id
      s.created_at = nowIso()
    } else {
      db().push_subscriptions.push({
        id: nextId(db().push_subscriptions),
        user_id: u.id,
        endpoint: ENDPOINT,
        created_at: nowIso(),
      })
    }
    S.save()
    return {}
  }
  /** オフにする・ログアウトする：この端末の登録を消す */
  function disablePush() {
    db().push_subscriptions = db().push_subscriptions.filter((s) => s.endpoint !== ENDPOINT)
    S.save()
  }
  const pushDeviceCount = (u) => db().push_subscriptions.filter((s) => s.user_id === u.id).length

  // ---- ダミーの通知（データを作った直後に、作ったデータから作る） ----
  // 連絡の宛先・質問の書き込み・未読のメッセージ・施設の状況・通報・出欠の催促から、それらしい通知を作る。
  S.onBuild((d, now) => {
    const later = (iso, ms) => new Date(new Date(iso).getTime() + ms).toISOString()
    const base = { noSave: true }
    const inRange = (iso) => now - new Date(iso) < KEEP_DAYS * DAY

    // 連絡：宛先の人に。連絡を読んだ人は、通知も既読にしておく
    for (const a of d.announcements) {
      if (!inRange(a.created_at)) continue
      for (const r of d.announcement_recipients.filter((x) => x.announcement_id === a.id))
        notify({
          ...base,
          type: typeOfAnnouncement(a),
          key: `announcement:${a.id}`,
          userIds: [r.user_id],
          title: a.title,
          body: a.body,
          link: `/announcements/${a.id}`,
          urgent: a.is_urgent,
          at: a.created_at,
          readAt: r.read_at,
        })
    }

    // 質問・回答：質問した人の書き込みは答える側（メンションがあればその人）へ、答える側の書き込みは質問した人へ
    for (const p of d.question_posts) {
      const q = d.questions.find((x) => x.id === p.question_id)
      if (!q || !inRange(p.created_at)) continue
      const author = S.user(p.author_id)
      const mentioned = d.question_post_mentions
        .filter((m) => m.post_id === p.id)
        .map((m) => m.user_id)
      const old = now - new Date(p.created_at) > 2 * DAY
      const common = {
        ...base,
        key: `question-post:${p.id}`,
        link: `/questions/${q.id}`,
        body: `${author ? author.name : '（退会した人）'}さんから`,
        at: p.created_at,
        readAt: old ? later(p.created_at, HOUR) : null,
      }
      if (p.side === 'ASKER') {
        const answerers = mentioned.length
          ? mentioned
          : q.department_id == null
            ? d.users.filter((x) => S.isOffice(x)).map((x) => x.id)
            : S.deptPeople(q.department_id, 'COACH').map((x) => x.id)
        notify({
          ...common,
          type: 'QUESTION',
          userIds: answerers.filter((id) => id !== p.author_id),
          title:
            q.department_id == null
              ? '問い合わせがあります'
              : `${S.department(q.department_id).name}に質問があります`,
        })
      } else {
        notify({
          ...common,
          type: 'ANSWER',
          userIds: [q.asked_by],
          title: '質問に回答がありました',
        })
        if (mentioned.length)
          notify({
            ...common,
            type: 'QUESTION',
            userIds: mentioned.filter((id) => id !== p.author_id && id !== q.asked_by),
            title: '質問の回答で呼ばれました',
          })
      }
    }

    // メッセージ：未読のあるトークに、知らせ方に合わせて（「全部」は未読の数だけ、「開くまで 1 件」は 1 件、「オフ」は入れない）
    for (const c of d.conversations.filter((x) => !x.deleted_at)) {
      for (const row of d.conversation_members.filter(
        (r) => r.conversation_id === c.id && !r.left_at,
      )) {
        const u = S.user(row.user_id)
        if (!u || !S.canTalk(u)) continue
        const pos = row.last_read_message_id || row.joined_after_message_id || 0
        const unread = d.messages.filter(
          (m) =>
            m.conversation_id === c.id &&
            m.id > pos &&
            m.kind === 'USER' &&
            m.sender_id !== u.id &&
            !m.retracted_at &&
            !m.hidden_at,
        )
        if (!unread.length) continue
        const mode = row.notify_mode || S.globalMode(u)
        if (mode === 'OFF') continue
        const list = mode === 'UNTIL_OPEN' ? unread.slice(0, 1) : unread
        for (const m of list)
          notify({
            ...base,
            type: 'MESSAGE',
            key: mode === 'UNTIL_OPEN' ? `message-unread:${c.id}:${pos}` : `message:${m.id}`,
            userIds: [u.id],
            title: messageTitle(c, S.user(m.sender_id)),
            body: '',
            link: `/talk/${c.id}`,
            at: m.created_at,
          })
      }
    }

    // 施設：予定のある施設に「使えない」状況が入った（予定のある部門の指導者と事務局）
    for (const st of d.place_statuses.filter((s) => s.stage === 'UNAVAILABLE' && !s.resolved_at)) {
      const events = S.affectedEvents(st)
      if (!events.length) continue
      notify({
        ...base,
        type: 'FACILITY',
        key: `place-status:${st.id}:${st.updated_at}`,
        userIds: facilityTargets(events),
        title: facilityTitle(st),
        body: `${st.body}（対象の予定 ${events.length} 件）`,
        link: `/places/${st.place_id}`,
        at: st.created_at,
      })
    }

    // 通報：事務局へ（通報された本人を除く）
    for (const r of d.reports) {
      const m = d.messages.find((x) => x.id === r.message_id)
      notify({
        ...base,
        type: 'REPORT',
        key: `report:${r.id}`,
        userIds: reportTargets(m),
        title: 'メッセージの通報がありました',
        body: '',
        link: `/admin/reports/${r.id}`,
        at: r.created_at,
      })
    }

    // 出欠の催促：回答期限の前日 18:00 に、答えていない本人と、子が答えていない保護者へ
    const yesterday18 = at(addDays(startOfDay(now), -1), 18, 0)
    for (const ev of d.events) {
      if (!ev.attendance_required || ev.canceled_at || !ev.attendance_deadline) continue
      const dl = new Date(ev.attendance_deadline)
      // 催促の時刻（期限の前日 18:00）が昨日の 18:00 だった、まだ始まっていない予定（期限は今日）
      const remindAt = at(addDays(startOfDay(dl), -1), 18, 0)
      if (remindAt !== yesterday18 || new Date(ev.starts_at) < now) continue
      const people = new Map()
      for (const t of S.attendanceTargets(ev)) {
        const a = S.attendance(ev.id, t.id)
        if (a && a.status) continue
        const add = (id, child) => {
          if (!people.has(id)) people.set(id, [])
          if (child) people.get(id).push(child.given_name)
        }
        add(t.id, null)
        for (const g of S.guardians(t)) if (S.canSeeEvent(g, ev)) add(g.id, t)
      }
      for (const [id, kids] of people)
        notify({
          ...base,
          type: 'REMINDER',
          key: `attendance-reminder:${ev.id}:${ev.attendance_deadline}`,
          userIds: [id],
          title: `出欠の回答がまだです：${md(ev.starts_at)} ${ev.title}`,
          body: `${kids.length ? `${kids.join('・')}さんの` : ''}回答期限は ${mdhm(ev.attendance_deadline)} です`,
          link: `/events/${ev.id}`,
          at: remindAt,
        })
    }
  })

  // ---- 宛先と題名（ほかの store からも使う） ----
  /** メッセージの通知の題名（本文は入れない。notification.md 5.5） */
  function messageTitle(c, sender) {
    if (c.type === 'GROUP') return `${c.name}に新しいメッセージがあります`
    return `${sender && !sender.deleted_at ? sender.name : '（退会した人）'}さんからメッセージがあります`
  }
  /** 施設の「使えない」の通知の宛先：予定のある部門の指導者と、事務局 */
  function facilityTargets(events) {
    const ids = new Set(
      db()
        .users.filter((x) => !x.deleted_at && S.isOffice(x))
        .map((x) => x.id),
    )
    for (const deptId of new Set(events.map((e) => e.department_id)))
      if (deptId != null) for (const c of S.deptPeople(deptId, 'COACH')) ids.add(c.id)
    return [...ids]
  }
  const facilityTitle = (st) => `施設が使えません：${S.place(st.place_id).name}`
  /** 通報の通知の宛先：事務局（通報されたメッセージを送った本人を除く） */
  const reportTargets = (m) =>
    db()
      .users.filter((x) => !x.deleted_at && S.isOffice(x) && (!m || x.id !== m.sender_id))
      .map((x) => x.id)

  Object.assign(S, {
    NOTIFICATION_TYPES: TYPES,
    notify,
    notifyAnnouncement,
    myNotifications,
    unreadNotificationCount,
    readNotification,
    readAllNotifications,
    readNotificationsAt,
    settingTypes,
    canChangeSettings,
    channelSetting,
    setChannel,
    setMessageMode,
    DEVICES,
    deviceKind,
    setDeviceKind,
    pushBlock,
    pushOnHere,
    enablePush,
    disablePush,
    pushDeviceCount,
    messageTitle,
    facilityTargets,
    facilityTitle,
    reportTargets,
  })
})(window)
