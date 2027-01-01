/*
 * SCR-30 トーク一覧（/talk）・SCR-31 トーク（/talk/:id）・SCR-32 ユーザーを探す（/talk/search）・
 * SCR-33 お気に入り（/talk/favorites）
 * 決まり：message.md 5 章・6 章、通報は report.md 5.2、画面設計書 SCR-30〜33
 * グループの管理（SCR-56）と通報への対応（SCR-57・58）は moderation.js、全体の知らせ方（SCR-40）は settings.js。
 */
;(function (root) {
  'use strict'

  const { esc, icon, hm, md, sameDay, addDays } = root.U
  const S = root.Store
  const UI = root.UI
  const App = root.App

  const PAGE = 30 // 最初に読む数と、「前のメッセージを読む」で足す数（message.md 5.10）
  const POLL_MS = 5000 // 開いている間に新しいメッセージを確かめる間隔
  const limits = {} // トークごとに、いま出しているメッセージの数
  const lastNotified = {} // トークごとに、直前に送ったメッセージの通知の宛先（プロトタイプでは届かない）
  let pollTimer = null

  const ERRORS = {
    NOT_FOUND: 'このトークは開けません',
    FORBIDDEN: 'この操作はできません',
    PEER_UNAVAILABLE: 'この方には、メッセージを送れません',
    RETRACT_EXPIRED: '送ってから 24 時間を過ぎたため、取り消せません',
    ALREADY_RETRACTED: 'このメッセージは取り消されています',
    MESSAGE_HIDDEN: 'このメッセージは事務局により非表示になりました',
    CANNOT_REPORT: 'このメッセージは通報できません',
    ALREADY_REPORTED: 'このメッセージは、もう通報しています',
    FAVORITE_LIMIT: 'お気に入りは 100 人までです',
    VALIDATION_ERROR: 'この方とはメッセージをやり取りできません',
  }

  /** 一覧の日時：今日は時刻、昨日は「昨日」、それより前は月日（message.md 5.11） */
  function listTime(iso, now) {
    if (sameDay(iso, now)) return hm(iso)
    if (sameDay(iso, addDays(now, -1))) return '昨日'
    const d = new Date(iso)
    return `${d.getMonth() + 1}/${d.getDate()}`
  }
  const countText = (n) => (n > 99 ? '99+' : String(n))

  /** 右上の 🔍・☆（ヘッダーに出す） */
  const listActions = () =>
    '<a class="icon-btn" href="#/talk/search" aria-label="ユーザーを探す">' +
    icon('search') +
    '</a>'
  /** 上のタブ：「トーク」（SCR-30）と「お気に入り」（SCR-33）を切り替える */
  const talkTabs = (active) =>
    `<div class="qa-tabs talk-tabs" role="tablist">${[
      ['list', '#/talk', 'トーク'],
      ['fav', '#/talk/favorites', 'お気に入り'],
    ]
      .map(
        ([id, href, label]) =>
          `<a role="tab" aria-selected="${id === active}" class="${id === active ? 'on' : ''}" href="${href}">${label}</a>`,
      )
      .join('')}</div>`

  // ---- ユーザー行（SCR-31 のメンバー一覧・SCR-32・SCR-33 で同じ部品。message.md 6 章） ----
  function favButton(u, x) {
    const on = S.isFavorite(u, x)
    return `<button type="button" class="fav-btn ${on ? 'on' : ''}" data-action="talk-fav" data-user="${x.id}" aria-pressed="${on}" aria-label="${esc(x.name)}さんを${on ? 'お気に入りから外す' : 'お気に入りに入れる'}">${on ? '★' : '☆'}</button>`
  }
  /** opts.self：自分の行（タップできない）。opts.unavailable：今はトークを使えない人 */
  function userRow(u, x, opts = {}) {
    const role = S.shortRole(x)
    if (opts.self)
      return `<div class="user-row self"><div class="user-main"><b>${esc(x.name)}</b><span class="muted">（自分）</span><span class="user-role">${esc(role)}</span></div></div>`
    if (opts.unavailable)
      return `<div class="user-row off"><div class="user-main"><b>${esc(x.name)}</b><span class="user-role muted">（今はトークを使えません）</span></div></div>`
    return `<div class="user-row" ${opts.index != null ? `data-index="${opts.index}"` : ''}>
        <button type="button" class="user-main" data-action="talk-open-direct" data-user="${x.id}" aria-label="${esc(x.name)}さん（${esc(S.fullRole(x))}）に個別メッセージ">
          <b>${esc(x.name)}</b><span class="user-role">${esc(role)}</span>
        </button>
        ${favButton(u, x)}
      </div>`
  }

  // ---- SCR-30 トーク一覧 ----
  function listPage(ctx) {
    const u = ctx.user
    const list = S.myConversations(u)
    if (!list.length)
      return `${talkTabs('list')}<div class="empty"><p>ユーザーを探して、メッセージを送ってみましょう</p><p><a class="btn-main btn-inline" href="#/talk/search">ユーザーを探す</a></p></div>`
    const rows = list
      .map((c) => {
        const n = S.unreadCount(u, c)
        const off = S.effectiveMode(u, c) === 'OFF'
        const group = c.type === 'GROUP'
        return `
          <a class="talk-row ${n ? 'has-unread' : ''}" href="#/talk/${c.id}">
            <span class="talk-icon" aria-label="${group ? 'グループ' : '個別メッセージ'}">${group ? icon('users') : icon('user')}</span>
            <span class="talk-main">
              <span class="talk-line1">
                <b class="talk-name">${esc(S.titleOf(u, c))}</b>
                ${off ? `<span class="talk-off" aria-label="通知オフ">${icon('bellOff')}</span>` : ''}
                <span class="talk-time">${esc(listTime(S.lastMessageAt(u, c), ctx.now))}</span>
              </span>
              <span class="talk-line2">
                <span class="talk-last">${esc(S.lastLine(u, c))}</span>
                ${n ? `<span class="talk-count" aria-label="未読 ${n} 件">${countText(n)}</span>` : ''}
              </span>
            </span>
          </a>`
      })
      .join('')
    return `${talkTabs('list')}<div class="talk-list">${rows}</div>`
  }

  // ---- SCR-31 トーク ----
  function talkPage(ctx) {
    const u = ctx.user
    const c = S.conversation(Number(ctx.params.id))
    // メンバーでないトークは 404（事務局も。あるかどうかも教えない）
    if (!c || !S.canOpen(u, c)) return null
    const firstUnread = firstUnreadId(u, c)
    S.markTalkRead(u, c) // 開いて、いちばん新しいメッセージが出たら既読（下のタブの数もこのあとで数える）
    const group = c.type === 'GROUP'
    const peer = S.peerOf(u, c)
    const head = group
      ? `<div class="talk-title"><b>${esc(c.name)}</b> <span class="muted">(${S.members(c).length}人)</span></div>`
      : `<div class="talk-title"><b>${esc(S.titleOf(u, c))}</b>${peer && !peer.deleted_at ? ` <span class="muted small">${esc(S.shortRole(peer))}</span>` : ''}</div>${peer && S.canTalk(peer) ? favButton(u, peer) : ''}`
    const mode = S.effectiveMode(u, c)
    return `
      <div class="talk-page ${group ? 'is-group' : ''}" data-conv="${c.id}">
        <div class="talk-main-col">
          <div class="talk-head">
            ${head}
            <span class="talk-head-btns">
              ${mode === 'OFF' ? `<span class="talk-off" aria-label="通知オフ">${icon('bellOff')}</span>` : ''}
              ${group ? `<button class="icon-btn talk-members-btn" data-action="talk-members" data-conv="${c.id}" aria-label="メンバー一覧">${icon('users')}</button>` : ''}
              <button class="icon-btn" data-action="talk-notify" data-conv="${c.id}" aria-label="このトークの通知">︙</button>
            </span>
          </div>
          <div class="talk-thread" id="talk-thread" aria-live="polite">${threadHtml(u, c, firstUnread)}</div>
          ${composer(u, c)}
        </div>
        ${group ? `<aside class="talk-side" aria-label="メンバー">${membersHtml(u, c)}</aside>` : ''}
      </div>`
  }

  /** 開く前の、最初の未読のメッセージ（「ここから未読」の線を出す） */
  function firstUnreadId(u, c) {
    const r = S.memberRow(c, u.id)
    const pos = r.last_read_message_id || r.joined_after_message_id || 0
    const m = S.visibleMessages(u, c).find(
      (x) =>
        x.id > pos && x.sender_id !== u.id && !S.isNotice(x) && !x.retracted_at && !x.hidden_at,
    )
    return m ? m.id : null
  }

  function threadHtml(u, c, firstUnread) {
    const all = S.visibleMessages(u, c)
    const limit = limits[c.id] || PAGE
    const shown = all.slice(-limit)
    const parts = []
    // 開いただけで 1 通もない個別メッセージ（送るまでトーク一覧には出さない）
    if (!all.length)
      return '<div class="empty-line">まだメッセージはありません。送ると、トーク一覧に出ます</div>'
    if (all.length > shown.length)
      parts.push(
        `<div class="talk-more"><button class="btn-sub btn-small" data-action="talk-older" data-conv="${c.id}">前のメッセージを読む（あと ${all.length - shown.length} 件）</button></div>`,
      )
    else if (c.type === 'GROUP' && (S.memberRow(c, u.id).joined_after_message_id || 0) > 0)
      parts.push(
        '<div class="talk-notice muted">グループに入る前のメッセージは表示されません</div>',
      )
    let prev = null
    for (const m of shown) {
      if (!prev || !sameDay(prev.created_at, m.created_at))
        parts.push(`<div class="talk-date"><span>${esc(md(m.created_at))}</span></div>`)
      if (m.id === firstUnread)
        parts.push('<div class="talk-unread-line"><span>ここから未読</span></div>')
      parts.push(messageHtml(u, c, m, prev))
      prev = m
    }
    return parts.join('')
  }

  /** 1 つのメッセージ。お知らせは真ん中に灰色、自分のものは右、ほかの人のものは左に名前と時刻 */
  function messageHtml(u, c, m, prev) {
    if (S.isNotice(m))
      return `<div class="talk-notice">${esc(m.body)}<span class="muted">・${esc(hm(m.created_at))}</span></div>`
    const mine = m.sender_id === u.id
    // 同じ人が続けて送ったときは、名前をくり返さない
    const sameSender =
      prev &&
      !S.isNotice(prev) &&
      prev.sender_id === m.sender_id &&
      sameDay(prev.created_at, m.created_at)
    let inner
    if (m.retracted_at) inner = '<span class="msg-gone">メッセージを取り消しました</span>'
    else if (m.hidden_at)
      inner = '<span class="msg-gone">このメッセージは事務局により非表示になりました</span>'
    else {
      const imgs = S.messageImages(m)
      inner = `${imgs.length ? `<div class="photos">${imgs.map((i) => UI.photoButton(i.label, i.id + 200)).join('')}</div>` : ''}${m.body ? `<div class="msg-text">${esc(m.body)}</div>` : ''}`
    }
    const reported = !mine && S.reportedByMe(u, m)
    const menu = messageMenu(u, c, m, mine)
    return `
      <div class="msg ${mine ? 'mine' : 'theirs'}" data-msg="${m.id}">
        ${!mine && !sameSender && c.type === 'GROUP' ? `<div class="msg-name">${esc(S.displayName(m.sender_id))}</div>` : ''}
        <div class="msg-row">
          <div class="msg-bubble ${m.retracted_at || m.hidden_at ? 'gone' : ''}">${inner}</div>
          <div class="msg-meta">
            ${reported ? '<span class="msg-reported">通報しました</span>' : ''}
            <span class="msg-time">${esc(hm(m.created_at))}</span>
          </div>
          ${menu}
        </div>
      </div>`
  }

  /**
   * [︙] のメニュー：自分のものは 24 時間以内なら「取り消す」だけ。
   * ほかの人のふつうのメッセージは「通報する」（通報したら「通報済み」で押せない）
   */
  function messageMenu(u, c, m, mine) {
    let item
    if (mine) {
      if (!S.canRetract(u, c, m)) return ''
      item = `<button type="button" data-action="talk-retract" data-conv="${c.id}" data-msg="${m.id}">取り消す</button>`
    } else {
      if (m.retracted_at || m.hidden_at) return ''
      item = S.reportedByMe(u, m)
        ? '<button type="button" disabled>通報済み</button>'
        : `<button type="button" data-action="talk-report" data-conv="${c.id}" data-msg="${m.id}">通報する</button>`
    }
    return `<div class="msg-menu-wrap"><button type="button" class="msg-menu-btn" data-action="talk-msg-menu" aria-haspopup="true" aria-expanded="false" aria-label="メッセージのメニュー">︙</button><div class="msg-menu" hidden>${item}</div></div>`
  }

  /** 下の入力欄。送れないとき（相手がやめた・使えない）は、入力欄の代わりに理由を出す */
  function composer(u, c) {
    const block = S.sendBlock(u, c)
    if (block && block.code === 'PEER_UNAVAILABLE')
      return `<div class="talk-blocked">${block.reason === 'LEFT_CLUB' ? 'この方はクラブをやめたため、メッセージを送れません' : 'この方は今、メッセージを受け取れません'}</div>`
    const note = lastNotified[c.id]
    return `
      <form class="talk-composer" data-form="talk-send" data-conv="${c.id}" novalidate>
        <div class="talk-compose-row">
          <label class="talk-photo" title="写真を付ける（デモ：見本の写真を 1 枚）"><input type="checkbox" name="photo"><span aria-hidden="true">${icon('photo')}</span><span class="sr-only">見本の写真を 1 枚付ける（デモ）</span></label>
          <textarea name="body" rows="1" placeholder="メッセージを入力" aria-label="メッセージ"></textarea>
          <button class="btn-main btn-inline" type="submit">送信</button>
        </div>
        <span class="field-error" data-for="body"></span>
        <div class="talk-compose-foot">
          <span class="muted small" data-photo-note hidden>見本の写真を 1 枚付けます（本番では 4 枚まで選べます）</span>
          ${note ? `<span class="muted small">${esc(note)}</span>` : ''}
          <button type="button" class="link small" data-action="talk-demo-reply" data-conv="${c.id}">（デモ）ほかのメンバーから返事が届く</button>
        </div>
      </form>`
  }

  function membersHtml(u, c) {
    const list = S.members(c)
    return `
      <h2 class="section-title">メンバー（${list.length}人）</h2>
      <div class="user-list">${list
        .map((x) =>
          userRow(u, x, { self: x.id === u.id, unavailable: x.id !== u.id && !S.canTalk(x) }),
        )
        .join('')}</div>
      <p class="muted small">名前を押すと、その人との個別メッセージを開きます。</p>`
  }

  /** トークの画面を出したあと：下までスクロールし、5 秒ごとに新しいメッセージを確かめる */
  function afterTalk(app, ctx) {
    const id = Number(ctx.params.id)
    scrollToBottom()
    clearInterval(pollTimer)
    pollTimer = setInterval(() => poll(id), POLL_MS)
    const form = app.querySelector('[data-form="talk-send"]')
    if (form) {
      // Enter で改行、送るのは「送信」ボタン（スマートフォンで誤って送らないように）。入力に合わせて高さを変える
      form.body.addEventListener('input', () => {
        form.body.style.height = 'auto'
        form.body.style.height = `${Math.min(form.body.scrollHeight, 140)}px`
      })
      form.photo.addEventListener('change', () => {
        form.querySelector('[data-photo-note]').hidden = !form.photo.checked
        form.querySelector('.talk-photo').classList.toggle('on', form.photo.checked)
      })
    }
  }
  function scrollToBottom() {
    const t = document.getElementById('talk-thread')
    if (t) t.scrollTop = t.scrollHeight
  }
  /** スレッドだけを描き直す（入力中の文を消さないため） */
  function refreshThread(c, opts = {}) {
    const t = document.getElementById('talk-thread')
    if (!t) return
    const u = S.currentUser()
    const fromBottom = t.scrollHeight - t.scrollTop
    const nearBottom = fromBottom - t.clientHeight < 80
    t.innerHTML = threadHtml(u, c, null)
    if (opts.keep) t.scrollTop = t.scrollHeight - fromBottom
    else if (nearBottom || opts.bottom) t.scrollTop = t.scrollHeight
  }
  /** 見えている数を、表示の後ろを変えずに覚え直す */
  const signature = (u, c) =>
    S.visibleMessages(u, c)
      .map((m) => `${m.id}${m.retracted_at ? 'r' : ''}${m.hidden_at ? 'h' : ''}`)
      .join(',')
  let lastSig = ''
  function poll(id) {
    const u = S.currentUser()
    // ほかの画面に移った・裏に回ったときは確かめない
    if (!location.hash.startsWith(`#/talk/${id}`) || !u) return clearInterval(pollTimer)
    if (document.hidden) return
    const c = S.conversation(id)
    if (!c || !S.canOpen(u, c)) {
      clearInterval(pollTimer)
      UI.toast('このトークは開けなくなりました')
      return App.go('#/talk')
    }
    const sig = signature(u, c)
    if (sig === lastSig) return
    lastSig = sig
    refreshThread(c)
    S.markTalkRead(u, c)
    refreshTabCount(u)
  }
  /** 下のタブ・左のメニューの「トーク」の未読の数を数え直す */
  function refreshTabCount(u) {
    const n = S.totalUnread(u)
    document.querySelectorAll('a[href="#/talk"]').forEach((a) => {
      const holder = a.querySelector('.tab-icon') || a
      holder.querySelector('.tab-count')?.remove()
      if (n) holder.insertAdjacentHTML('beforeend', UI.talkCount(n))
    })
  }
  document.addEventListener('visibilitychange', () => {
    // 前に戻ったら、すぐに 1 回確かめる
    const m = location.hash.match(/^#\/talk\/(\d+)/)
    if (!document.hidden && m) poll(Number(m[1]))
  })

  // ---- 送る ----
  App.action('submit:talk-send', (form) => {
    const u = S.currentUser()
    const c = S.conversation(Number(form.dataset.conv))
    const res = S.sendMessage(u, c, { body: form.body.value, photo: form.photo.checked })
    const err = form.querySelector('[data-for="body"]')
    if (res.error === 'VALIDATION_ERROR') {
      err.textContent = res.fields.body
      return
    }
    if (res.error) {
      UI.toast(ERRORS[res.error] || '送れませんでした')
      return App.render()
    }
    err.textContent = ''
    lastNotified[c.id] = notifiedText(res)
    // 送った人の画面には、次の確かめを待たずにすぐ出す
    App.render()
  })
  /** 通知の宛先の出し方：「山田 健一さんほか 2 人に通知（プロトタイプでは届きません）」 */
  function notifiedText(res) {
    const head = res.notified.length
      ? `${res.notified[0].name}さん${res.notified.length > 1 ? `ほか ${res.notified.length - 1} 人` : ''}に通知します`
      : 'だれにも通知しません'
    const silent = res.silent.length
      ? `（知らせ方が「オフ」「開くまで 1 件」の ${res.silent.length} 人には送りません）`
      : ''
    return `送信しました：${head}${silent}。プロトタイプでは届きません`
  }

  App.action('talk-older', (el) => {
    const c = S.conversation(Number(el.dataset.conv))
    limits[c.id] = (limits[c.id] || PAGE) + PAGE
    refreshThread(c, { keep: true })
  })

  // ---- [︙] のメニュー ----
  App.action('talk-msg-menu', (el) => {
    const menu = el.nextElementSibling
    const open = menu.hidden
    closeMenus()
    menu.hidden = !open
    el.setAttribute('aria-expanded', String(open))
    if (open) menu.querySelector('button:not([disabled])')?.focus()
  })
  function closeMenus() {
    document.querySelectorAll('.msg-menu').forEach((m) => (m.hidden = true))
    document
      .querySelectorAll('.msg-menu-btn')
      .forEach((b) => b.setAttribute('aria-expanded', 'false'))
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.msg-menu-wrap')) closeMenus()
  })

  function findMessage(el) {
    const u = S.currentUser()
    const c = S.conversation(Number(el.dataset.conv))
    const m = S.message(Number(el.dataset.msg))
    return { u, c, m }
  }

  // ---- 取り消す（message.md 5.5） ----
  App.action('talk-retract', (el) => {
    closeMenus()
    const { u, c, m } = findMessage(el)
    const block = S.retractBlock(u, c, m)
    if (block) return UI.toast(ERRORS[block])
    UI.dialog({
      title: 'メッセージを取り消す',
      body: '<p>このメッセージを取り消します。写真も見えなくなります。元に戻せません。</p><p class="muted small">メンバーには「メッセージを取り消しました」と出ます。直すことはできないので、直したいときは取り消して送り直してください。</p>',
      ok: '取り消す',
      danger: true,
      onOk: () => {
        const res = S.retract(u, c, m)
        UI.toast(res.error ? ERRORS[res.error] : 'メッセージを取り消しました')
        refreshThread(c)
      },
    })
  })

  // ---- 通報する（report.md 5.2・画面設計書 SCR-31） ----
  App.action('talk-report', (el) => {
    closeMenus()
    const { u, c, m } = findMessage(el)
    const block = S.reportBlock(u, c, m)
    if (block) return UI.toast(ERRORS[block])
    const reasons = Object.entries(S.REPORT_REASONS)
      .map(
        ([k, label], i) =>
          `<label class="check"><input type="radio" name="reason" value="${k}" ${i === 0 ? 'checked' : ''}> ${esc(label)}</label>`,
      )
      .join('')
    UI.dialog({
      title: 'メッセージを通報する',
      body: `
        <div class="report-quote">${esc(S.displayName(m.sender_id))}：${esc(S.messageLine(m))}</div>
        <div class="field"><span class="field-label">理由</span>${reasons}</div>
        <label class="field">ひとこと（「その他」は必須・500 文字まで）<textarea name="comment" rows="3"></textarea></label>
        <p class="muted small">通報したことは、相手には知らされません。事務局が確かめて対応します。</p>`,
      ok: '通報する',
      danger: true,
      onOk: (form, fail) => {
        const res = S.report(u, c, m, {
          reason: form.querySelector('[name=reason]:checked')?.value,
          comment: form.comment.value,
        })
        if (res.error === 'VALIDATION_ERROR') {
          fail(Object.values(res.fields)[0])
          return false
        }
        UI.toast(res.error ? ERRORS[res.error] : '事務局に通報しました')
        refreshThread(c)
      },
    })
  })

  // ---- ︙ → 通知（このトークの知らせ方。message.md 5.7） ----
  App.action('talk-notify', (el) => {
    const u = S.currentUser()
    const c = S.conversation(Number(el.dataset.conv))
    if (!S.canOpen(u, c)) return
    const own = S.ownMode(u, c)
    const opts = [
      ['', `全体の設定に合わせる（今は「${S.MODE_LABELS[S.globalMode(u)]}」）`],
      ['ALL', '全部：メッセージごとに通知する'],
      ['UNTIL_OPEN', '開くまで 1 件：このトークを開くまで、通知は 1 件だけ'],
      ['OFF', 'オフ：通知しない（トーク一覧の未読の数だけ）'],
    ]
    UI.dialog({
      title: 'このトークの通知',
      body: `${opts
        .map(
          ([v, label]) =>
            `<label class="check"><input type="radio" name="mode" value="${v}" ${(own || '') === v ? 'checked' : ''}> ${esc(label)}</label>`,
        )
        .join('')}
        <p class="muted small">全体の知らせ方と、メール・Web Push のオン・オフは「設定」で変えます。</p>`,
      ok: '保存',
      onOk: (form) => {
        const v = form.querySelector('[name=mode]:checked').value || null
        S.setMode(u, c, v)
        UI.toast(`このトークの通知を「${v ? S.MODE_LABELS[v] : '全体の設定に合わせる'}」にしました`)
        App.render()
      },
    })
  })

  // ---- 👥 メンバー一覧（スマートフォン。パソコンでは右側に常に出す） ----
  App.action('talk-members', (el) => {
    const u = S.currentUser()
    const c = S.conversation(Number(el.dataset.conv))
    if (!S.canOpen(u, c)) return
    UI.modal({ title: c.name, body: `<div class="talk-members-modal">${membersHtml(u, c)}</div>` })
  })

  // ---- 個別メッセージを開く（UC-MSG-03） ----
  App.action('talk-open-direct', (el) => {
    const u = S.currentUser()
    const res = S.openDirect(u, Number(el.dataset.user))
    if (res.error) {
      UI.toast(
        ERRORS[res.error] === ERRORS.NOT_FOUND
          ? 'この方とはメッセージをやり取りできません'
          : ERRORS[res.error],
      )
      return
    }
    UI.closeModal()
    App.go(`#/talk/${res.conversation.id}`)
  })

  // ---- お気に入り（message.md 5.14） ----
  /** ☆・★ を、画面の中の同じ人のボタンすべてで切り替える（検索の入力を消さないよう、描き直さない） */
  function paintFav(u, x) {
    document.querySelectorAll(`.fav-btn[data-user="${x.id}"]`).forEach((b) => {
      b.outerHTML = favButton(u, x)
    })
  }
  App.action('talk-fav', (el) => {
    const u = S.currentUser()
    const x = S.user(Number(el.dataset.user))
    if (!x) return
    if (S.isFavorite(u, x)) {
      S.removeFavorite(u, x)
      const onList = location.hash.startsWith('#/talk/favorites')
      if (onList) App.render()
      else paintFav(u, x)
      UI.toast(`${x.name}さんをお気に入りから外しました`, {
        label: '元に戻す',
        onClick: () => {
          S.addFavorite(u, x)
          if (location.hash.startsWith('#/talk/favorites')) App.render()
          else paintFav(u, x)
        },
      })
      return
    }
    const res = S.addFavorite(u, x)
    if (res.error) return UI.toast(ERRORS[res.error])
    paintFav(u, x)
    UI.toast(`${x.name}さんをお気に入りに入れました`)
  })

  // ---- デモ：ほかのメンバーから返事が届く（5 秒ごとの確かめで画面に出る） ----
  App.action('talk-demo-reply', (el) => {
    const u = S.currentUser()
    const c = S.conversation(Number(el.dataset.conv))
    UI.toast('（デモ）2 秒後に返事が届きます。5 秒ごとの確かめで画面に出ます')
    setTimeout(() => S.demoReply(u, c), 2000)
  })

  // ---- SCR-32 ユーザーを探す ----
  let lastQuery = ''
  function searchPage(ctx) {
    return `
      <div class="search-box">
        <input type="search" id="user-search" value="${esc(lastQuery)}" placeholder="名前・ふりがなで探す" aria-label="名前・ふりがなで探す" autocomplete="off" maxlength="40" role="combobox" aria-expanded="true" aria-controls="search-results">
      </div>
      <div id="search-results" role="listbox" aria-label="候補">${resultsHtml(ctx.user, lastQuery)}</div>
      <p class="muted small">名前を押すと、その人との個別メッセージを開きます。☆ でお気に入りに入れます。パソコンでは ↑↓ で選んで Enter で開けます。</p>`
  }
  function resultsHtml(u, q) {
    if (!S.normalizeKana(q))
      return '<div class="empty-line">名前を 1 文字以上入れてください（ひらがな・カタカナ・漢字）</div>'
    const res = S.searchUsers(u, q)
    if (res.error) return '<div class="empty-line">20 文字以内で入れてください</div>'
    if (!res.users.length) return '<div class="empty-line">見つかりませんでした</div>'
    return `<div class="user-list">${res.users.map((x, i) => userRow(u, x, { index: i })).join('')}</div>${res.hasMore ? '<div class="muted small search-more">さらに文字を入れて絞り込んでください</div>' : ''}`
  }
  function afterSearch(app, ctx) {
    const input = app.querySelector('#user-search')
    const box = app.querySelector('#search-results')
    let timer = null
    let seq = 0
    let active = -1
    input.focus()
    input.setSelectionRange(input.value.length, input.value.length)
    input.addEventListener('input', () => {
      // 入力が 0.3 秒止まったら探す（1 文字ごとにサーバーに問い合わせないため）
      clearTimeout(timer)
      const mine = ++seq
      timer = setTimeout(() => {
        if (mine !== seq) return // 前の問い合わせの答えは捨てる
        lastQuery = input.value
        box.innerHTML = resultsHtml(ctx.user, lastQuery)
        active = -1
      }, 300)
    })
    input.addEventListener('keydown', (e) => {
      const rows = [...box.querySelectorAll('.user-row[data-index]')]
      if (!rows.length) return
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length
        rows.forEach((r, i) => r.classList.toggle('active', i === active))
        rows[active].scrollIntoView({ block: 'nearest' })
      } else if (e.key === 'Enter' && active >= 0) {
        e.preventDefault()
        rows[active].querySelector('.user-main').click()
      }
    })
  }

  // ---- SCR-33 お気に入り ----
  function favoritesPage(ctx) {
    const u = ctx.user
    const list = S.favorites(u)
    if (!list.length)
      return `${talkTabs('fav')}<div class="empty"><p>ユーザーを探す画面やトークのメンバー一覧で ☆ を押すと、ここに表示されます</p><p><a href="#/talk/search">ユーザーを探す</a></p></div>`
    return `${talkTabs('fav')}<div class="user-list">${list.map((x) => userRow(u, x)).join('')}</div><p class="muted small">名前を押すと、その人との個別メッセージを開きます。お気に入りは自分だけに見えます。</p>`
  }

  const talkUser = (u) => S.canTalk(u)
  // 固定の URL は /talk/:id より先に登録する
  App.route('/talk/search', {
    title: 'ユーザーを探す',
    back: true,
    allow: talkUser,
    render: searchPage,
    after: afterSearch,
  })
  App.route('/talk/favorites', {
    title: 'トーク',
    allow: talkUser,
    render: favoritesPage,
    actions: listActions,
  })
  App.route('/talk', { title: 'トーク', allow: talkUser, render: listPage, actions: listActions })
  App.route('/talk/:id', {
    title: 'トーク',
    back: true,
    allow: talkUser,
    render: talkPage,
    after: (app, ctx) => {
      lastSig = signature(ctx.user, S.conversation(Number(ctx.params.id)))
      afterTalk(app, ctx)
    },
  })
})(window)
