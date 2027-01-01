/*
 * 画面の部品：ヘッダー・下のタブ／左のメニュー・範囲の印・予定カード・連絡カード・出欠ボタン・トースト
 * 部品の名前と中身は docs/03_screen_design.md 1.4「共通コンポーネント」に合わせている。
 */
;(function (root) {
  'use strict'

  const { esc, icon, md, ymd, hm, mdhm, relDay, sameDay, startOfDay, DAY } = root.U
  const { dateOnly } = root.MockData
  const S = root.Store

  // 部門の色：部門を作った順に 8 色をくり返す（calendar-contacts.md 5.6）。カレンダーの中だけで使う。
  // どれも落ち着いた色で、白い文字との明るさの比は 4.5 以上（画面設計書 1.6）
  const DEPT_COLORS = [
    '#3d6294',
    '#96592f',
    '#4a7052',
    '#75507f',
    '#8f4a5c',
    '#2f6f78',
    '#6b6a35',
    '#5b6672',
  ]
  const CLUB_COLOR = '#1d2329'

  function deptColor(deptId) {
    if (deptId == null) return CLUB_COLOR
    const ids = S.db()
      .departments.map((d) => d.id)
      .sort((a, b) => a - b)
    return DEPT_COLORS[ids.indexOf(deptId) % DEPT_COLORS.length]
  }

  /** 範囲の印：[全体] / [サッカー] / [卓球（閉鎖）]。色は付けず、文字で分ける */
  function scopeBadge(deptId) {
    const label =
      deptId == null
        ? '全体'
        : `${S.department(deptId).short}${S.isClosedDept(deptId) ? '（閉鎖）' : ''}`
    return `<span class="badge ${deptId == null ? 'badge-club' : ''}">${esc(label)}</span>`
  }

  // ---- 閉鎖した部門の記録（calendar-contacts.md 5.8） ----
  /** 記録の画面の URL。カレンダーは、閉鎖した日のある月を開く */
  const recordHref = (d, tab) =>
    ({
      calendar: `#/calendar?scope=${d.id}&d=${dateOnly(d.closed_at)}`,
      announcements: `#/announcements?scope=${d.id}`,
      inbox: `#/qa?tab=inbox&scope=${d.id}`,
      faq: `#/qa?tab=faq&scope=${d.id}`,
    })[tab]
  const RECORD_TABS = [
    ['calendar', '予定'],
    ['announcements', '連絡'],
    ['inbox', '質問'],
    ['faq', 'Q&A'],
  ]
  /** 記録の画面の上：「卓球部門（閉鎖）の記録」・一覧に戻る・予定と連絡と質問と Q&A の切り替え */
  function recordHead(d, tab) {
    return `
      <div class="record-head">
        <a href="#/admin/departments?tab=closed">← 閉鎖した部門の一覧に戻る</a>
        <h2 class="record-title">${esc(d.name)}（閉鎖）の記録</h2>
        <div class="muted small">${ymd(d.closed_at)} に閉鎖しました。見るだけで、変えることはできません</div>
        <div class="segmented small-seg" role="tablist">
          ${RECORD_TABS.map(
            ([id, label]) =>
              `<a role="tab" aria-selected="${id === tab}" class="${id === tab ? 'on' : ''}" href="${esc(recordHref(d, id))}">${esc(label)}</a>`,
          ).join('')}
        </div>
      </div>`
  }
  /** 詳細の画面の上の帯（閉鎖した部門のものだけ） */
  const closedBanner = (deptId) =>
    S.isClosedDept(deptId)
      ? '<div class="banner closed-banner">この部門は閉鎖されています（記録を見るだけ）</div>'
      : ''

  // ---- メニュー（画面設計書 1.5） ----
  function tabsFor(u) {
    if (S.isOffice(u)) {
      return [
        { href: '#/admin', icon: 'board', label: '全体の状況' },
        { href: '#/calendar', icon: 'calendar', label: 'カレンダー' },
        { href: '#/announcements', icon: 'announce', label: '連絡' },
        { href: '#/talk', icon: 'talk', label: 'トーク' },
        { href: '#/more', icon: 'menu', label: '管理' },
      ]
    }
    if (S.isChild(u)) {
      return [
        { href: '#/', icon: 'home', label: 'ホーム' },
        { href: '#/calendar', icon: 'calendar', label: 'カレンダー' },
        { href: '#/announcements', icon: 'announce', label: '連絡' },
        { href: '#/contacts', icon: 'phone', label: '連絡先' },
      ]
    }
    const tabs = [
      { href: '#/', icon: 'home', label: 'ホーム' },
      { href: '#/calendar', icon: 'calendar', label: 'カレンダー' },
      { href: '#/announcements', icon: 'announce', label: '連絡' },
    ]
    // トークは、事務局と指導者・保護者だけ（子ども・部門なしの会員は使わない。message.md 5.2）
    if (S.canTalk(u)) tabs.push({ href: '#/talk', icon: 'talk', label: 'トーク' })
    tabs.push({ href: '#/more', icon: 'menu', label: 'その他' })
    return tabs
  }

  /** 「その他」（事務局は「管理」）の中身。2 つ以上のロールを持つ人には、使えるものを全部出す */
  function moreItemsFor(u) {
    const groups = []
    const office = S.isOffice(u)
    const coach = S.hasRole(u, 'COACH')
    const hasKids = S.children(u).length > 0 || S.hasRole(u, 'GUARDIAN')
    if (office) {
      groups.push({
        title: '管理',
        items: [
          ['#/admin/departments', 'building', 'クラブと部門'],
          ['#/places', 'place', '施設'],
          ['#/admin/users', 'users', 'ユーザー'],
          ['#/admin/invitations', 'mail', '招待'],
          ['#/admin/role-logs', 'record', '権限変更の記録'],
          ['#/admin/groups', 'talk', 'グループ'],
          ['#/admin/reports', 'flag', '通報'],
          ['#/admin/notification-failures', 'warn', '送れなかった通知'],
        ],
      })
    }
    const items = []
    if (office) items.push(['#/qa', 'question', '質問・問い合わせ・Q&A'])
    else if (S.showsScope(u)) items.push(['#/qa', 'question', '質問・Q&A'])
    else items.push(['#/qa', 'question', '問い合わせ・Q&A'])
    items.push(['#/contacts', 'phone', '連絡先'])
    if (coach) items.push(['#/roster', 'record', '名簿'])
    if (coach && !office) items.push(['#/places', 'place', '施設'])
    if (hasKids || (!S.showsScope(u) && !office))
      items.push(['#/settings/children', 'user', '子どものアカウント'])
    items.push(['#/settings', 'gear', '設定'])
    groups.push({ title: office ? 'そのほか' : '', items })
    return groups
  }

  /** メニューにない画面が、どのメニューの続きか（予定の詳細 → カレンダー など） */
  const MENU_PARENTS = { '/home': '/admin', '/events': '/calendar', '/questions': '/qa' }
  /**
   * 今の画面が入っているメニューの href。当てはまるもののうち、いちばん長いものを選ぶ
   * （/settings/children は「設定」でなく「子どものアカウント」）。なければ ''（通知の一覧など）
   */
  function activeMenu(u, path) {
    const top = `/${path.split('/')[1]}`
    const p = (MENU_PARENTS[top] || top) + path.slice(top.length)
    const hrefs = [
      ...tabsFor(u),
      ...moreItemsFor(u).flatMap((g) => g.items.map(([href]) => ({ href }))),
    ]
      .map((x) => x.href)
      .filter((href) => {
        const t = href.slice(1)
        // ホームと全体の状況は、その画面だけ（/admin/users などは「管理」に入る）
        return p === t || (t !== '/' && t !== '/admin' && p.startsWith(`${t}/`))
      })
    return hrefs.sort((a, b) => b.length - a.length)[0] || ''
  }

  /**
   * メニューの名前を「・」の後ろでだけ折り返す（「質問・問い合わせ・」｜「Q&A」）。
   * 日本語はどこでも折り返せるため、狭いと「問い合わ｜せ」のように切れて読みにくい
   */
  const wrapLabel = (label) =>
    String(label)
      .split(/(?<=・)/)
      .map((part) => `<span class="nowrap">${esc(part)}</span>`)
      .join('<wbr>')

  /** 受付の未回答の数の印（答える側だけ。0 なら出さない） */
  function qaCount(u) {
    const n = S.waitingCounts(u).total
    return n
      ? `<span class="tab-count" aria-label="未回答の質問 ${n} 件">${n > 99 ? '99+' : n}</span>`
      : ''
  }

  /** トークの未読の合計の印（message.md 5.8。0 なら出さない） */
  const talkCount = (n) =>
    n ? `<span class="tab-count" aria-label="未読 ${n} 件">${n > 99 ? '99+' : n}</span>` : ''

  // ---- 外枠 ----
  function shell(ctx, route, body) {
    const u = ctx.user
    const tabs = tabsFor(u)
    const active = activeMenu(u, ctx.path)
    // 下のタブにない画面は「その他」（事務局は「管理」）の中
    const activeTab = active && !tabs.some((t) => t.href === active) ? '#/more' : active
    const unread = S.unreadAnnouncements(u).length // 下のタブの「連絡」の数（未読の連絡）
    const bell = S.unreadNotificationCount(u) // ベルの数（通知の一覧の未読。notification.md 5.8）
    // 閉鎖した部門の記録では出さない（選択肢に閉鎖した部門がないため）
    const scopeSelect = route.scope && S.showsScope(u) && !ctx.record ? scopeSelector(ctx) : ''
    const back = route.back
      ? `<button class="icon-btn" data-action="back" aria-label="戻る">←</button>`
      : '<span class="icon-spacer"></span>'
    const childSettings = S.isChild(u)
      ? `<a class="icon-btn" href="#/settings" aria-label="設定">${icon('gear')}</a>`
      : ''
    const count = (t) => {
      if (t.href === '#/announcements' && unread)
        return `<span class="tab-count" aria-label="未読 ${unread} 件">${unread > 99 ? '99+' : unread}</span>`
      // 「その他」（事務局は「管理」）には、質問受付・問い合わせ受付の未回答の数（qa.md 5.9）
      if (t.href === '#/more') return qaCount(u)
      if (t.href === '#/talk') return talkCount(S.totalUnread(u))
      return ''
    }
    const tabHtml = tabs
      .map(
        (t) =>
          `<a class="tab ${t.href === activeTab ? 'active' : ''}" href="${ctx.menuHref(t.href)}"><span class="tab-icon">${icon(t.icon)}${count(t)}</span><span class="tab-label">${esc(t.label)}</span></a>`,
      )
      .join('')
    const sideMore = moreItemsFor(u)
      .map(
        (g) =>
          (g.title
            ? `<div class="side-title">${esc(g.title)}</div>`
            : '<div class="side-title"></div>') +
          g.items
            .map(
              ([href, name, label]) =>
                `<a class="side-item ${href === active ? 'active' : ''}" href="${ctx.menuHref(href)}"><span class="side-icon">${icon(name)}</span><span class="side-label">${wrapLabel(label)}</span>${href === '#/qa' ? qaCount(u) : ''}</a>`,
            )
            .join(''),
      )
      .join('')
    return `
      <div class="layout">
        <nav class="side" aria-label="メニュー">
          <div class="side-brand">${esc(S.db().club_settings.name)}</div>
          ${tabs
            .filter((t) => t.label !== 'その他' && t.label !== '管理')
            .map(
              (t) =>
                `<a class="side-item ${t.href === active ? 'active' : ''}" href="${ctx.menuHref(t.href)}"><span class="side-icon">${icon(t.icon)}</span><span class="side-label">${wrapLabel(t.label)}</span>${count(t)}</a>`,
            )
            .join('')}
          ${S.isChild(u) ? '' : sideMore}
        </nav>
        <div class="main">
          <header class="header">
            ${back}
            <h1 class="header-title">${esc(route.title)}</h1>
            <div class="header-right">
              ${route.actions ? route.actions(ctx) : ''}
              ${scopeSelect}
              <a class="icon-btn bell" href="#/notifications" aria-label="通知 未読 ${bell} 件">${icon('bell')}${bell ? `<span class="bell-count">${bell > 99 ? '99+' : bell}</span>` : ''}</a>
              ${childSettings}
            </div>
          </header>
          <main class="content">${body}</main>
        </div>
        <nav class="tabs tabs-${tabs.length}" aria-label="タブ">${tabHtml}</nav>
      </div>`
  }

  function scopeSelector(ctx) {
    const u = ctx.user
    const options = [
      ['all', 'すべて'],
      ['club', 'クラブ全体'],
      ...S.visibleDeptIds(u).map((id) => [String(id), S.department(id).name]),
    ]
    return `<select class="scope" data-action="scope" aria-label="範囲">
      ${options.map(([v, l]) => `<option value="${v}" ${ctx.scope === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}
    </select>`
  }

  // ---- 予定カード ----
  function dayLabel(ev, now) {
    const s = new Date(ev.starts_at)
    const e = new Date(ev.ends_at)
    const today = startOfDay(now)
    const multi = !sameDay(s, e)
    if (multi && s < today) {
      const total = Math.round((startOfDay(e) - startOfDay(s)) / DAY) + 1
      const nth = Math.round((today - startOfDay(s)) / DAY) + 1
      return `${md(ev.starts_at)}〜${md(ev.ends_at)}（${nth}/${total} 日目）`
    }
    if (multi) return `${md(ev.starts_at)} ${hm(ev.starts_at)}〜${md(ev.ends_at)} ${hm(ev.ends_at)}`
    return `${md(ev.starts_at)} ${hm(ev.starts_at)}〜${hm(ev.ends_at)}`
  }

  function placeLine(ev) {
    if (ev.canceled_at) return '' // 中止の予定は場所を出さない（calendar-contacts.md 5.5）
    const p = S.currentPlace(ev)
    if (ev.place_mode === 'RAIN' && ev.place_rain_id) {
      // 雨天時の場所に切り替えても、もとの通常時の場所を取り消し線で残す（どこから変わったか分かるように）
      const normal = S.place(ev.place_normal_id)
      return `<div class="place rain">${icon('umbrella')}雨天時の場所：${esc(p.name)}</div><div class="place place-normal">通常の場所：<s>${esc(normal ? normal.name : '')}</s></div>`
    }
    return `<div class="place">${esc(p ? p.name : '')}</div>`
  }

  function eventCard(ctx, ev, opts = {}) {
    const now = ctx.now
    const isToday =
      sameDay(ev.starts_at, now) || (new Date(ev.starts_at) < now && new Date(ev.ends_at) > now)
    const canceled = !!ev.canceled_at
    const attendanceHtml = opts.attendance === false || canceled ? '' : attendanceBlock(ctx, ev)
    return `
      <div class="card event-card ${canceled ? 'canceled' : ''} ${ev.place_mode === 'RAIN' ? 'is-rain' : ''}">
        <a class="card-link" href="#/events/${ev.id}">
          <div class="card-top">
            ${scopeBadge(ev.department_id)}
            ${isToday ? '<span class="badge badge-today">今日</span>' : ''}
            ${canceled ? '<span class="badge badge-canceled">中止</span>' : ''}
            <span class="when">${esc(dayLabel(ev, now))}</span>
          </div>
          <div class="card-title">${esc(ev.title)}</div>
          ${placeLine(ev)}
        </a>
        ${attendanceHtml}
      </div>`
  }

  /** 出欠の欄：指導者・事務局は集計、ほかは答えられる人ごとのボタン（attendance.md 5.7） */
  function attendanceBlock(ctx, ev, opts = {}) {
    if (!ev.attendance_required) return ''
    const u = ctx.user
    const rows = []
    if (opts.counts !== false && S.canSeeCounts(u, ev)) {
      const c = S.attendanceCounts(ev)
      rows.push(
        `<div class="att-counts">出席 ${c.PRESENT} / 欠席 ${c.ABSENT} / 未回答 ${c.NONE}</div>`,
      )
    }
    const people = S.answerablePeople(u, ev)
    // 事務局は部門の予定に答える人ではない。全体の予定だけ自分の分を出す
    for (const p of people) rows.push(attendanceRow(ctx, ev, p))
    if (!rows.length) return ''
    // 案内は、ボタンのある人にだけ出す（集計だけの指導者・事務局には出さない）
    const open = people.length > 0 && S.canAnswer(ev, ctx.now)
    const late = open && S.afterDeadline(ev, ctx.now)
    const multi = open && !sameDay(ev.starts_at, ev.ends_at)
    return `<div class="att">${rows.join('')}${multi ? `<div class="att-note">1 日でも出るなら「${ev.department_id == null ? '参加' : '出席'}」を選び、メモに書いてください</div>` : ''}${late ? '<div class="att-note">回答期限を過ぎています（始まるまでは答えられます）</div>' : ''}</div>`
  }

  function attendanceRow(ctx, ev, person) {
    const u = ctx.user
    const a = S.attendance(ev.id, person.id)
    const club = ev.department_id == null
    const labels = club ? ['参加', '不参加'] : ['出席', '欠席']
    const who = person.id === u.id ? '自分' : person.given_name
    const open = S.canAnswer(ev, ctx.now)
    // 中止の予定：ボタンを出さず、答えてあった出欠だけを文字で出す（attendance.md 6 章）
    if (ev.canceled_at) {
      const text = a && a.status ? labels[a.status === 'PRESENT' ? 0 : 1] : '未回答'
      return `<div class="att-row"><span class="att-who">${esc(who)}</span><span>${text}</span>${a && a.status && a.memo ? `<div class="att-memo">メモ：${esc(a.memo)}</div>` : ''}</div>`
    }
    const btn = (status, label) =>
      `<button class="att-btn ${a && a.status === status ? `on ${status === 'PRESENT' ? 'present' : 'absent'}` : ''}"
        data-action="answer" data-event="${ev.id}" data-person="${person.id}" data-status="${status}"
        ${open ? '' : 'disabled'}>${a && a.status === status ? '✓ ' : ''}${label}</button>`
    let note = ''
    if (a && a.status) {
      const by = S.user(a.answered_by)
      note = `<div class="att-by">${esc(by ? by.given_name : '')}さんが回答（${mdhm(a.answered_at)}）</div>`
      // メモは答えたあとに書ける（attendance.md UC-ATT-01）
      if (a.memo || open)
        note += `<div class="att-memo">${a.memo ? `<span>メモ：${esc(a.memo)}</span>` : ''}${open ? `<button class="link" data-action="ev-memo" data-id="${ev.id}" data-person="${person.id}">${a.memo ? 'メモを直す' : 'メモを書く'}</button>` : ''}</div>`
    } else {
      // 日付が変わって未回答に戻った人には、前の回答を添える（attendance.md 5.4）
      const prev = a && a.previous_status ? labels[a.previous_status === 'PRESENT' ? 0 : 1] : ''
      if (!open)
        note = `<div class="att-by">未回答のまま始まりました${prev ? `（前の回答：${prev}）` : ''}</div>`
      else if (prev)
        note = `<div class="att-by att-again">日付が変わったので、もう一度答えてください（前の回答：${prev}）</div>`
    }
    return `<div class="att-row"><span class="att-who">${esc(who)}</span><span class="att-btns">${btn('PRESENT', labels[0])}${btn('ABSENT', labels[1])}</span>${note}</div>`
  }

  // ---- 連絡カード ----
  /** 連絡カード：題名・範囲の印・予定の印・送った人・日時・未読・📷 と 1 枚目の写真・直した印（announcement.md 5.9） */
  function announcementCard(ctx, a, opts = {}) {
    const r = S.myRecipient(ctx.user, a.id)
    const unread = r && !r.read_at
    const stats = opts.stats ? S.readStats(a) : null
    const imgs = S.images(a)
    const action = a.event_action ? S.ACTION_LABELS[a.event_action] : ''
    return `
      <a class="card ann-card ${a.is_urgent ? 'urgent' : ''} ${imgs.length ? 'has-photo' : ''}" href="#/announcements/${a.id}">
        ${imgs.length ? `<span class="ann-thumb">${photoThumb(imgs[0].label, imgs[0].id)}</span>` : ''}
        <div class="card-top">
          ${a.is_urgent ? '<span class="badge badge-urgent">緊急</span>' : ''}
          ${scopeBadge(a.department_id)}
          ${action ? `<span class="badge badge-action">${esc(action)}</span>` : ''}
          <span class="card-title-inline">${esc(a.title)}${imgs.length ? ` <span class="muted" aria-label="写真 ${imgs.length} 枚">${icon('photo')}${imgs.length > 1 ? imgs.length : ''}</span>` : ''}</span>
        </div>
        <div class="card-sub">
          ${esc(S.senderLabel(a))}・${esc(relDay(a.created_at, ctx.now))}
          ${a.edited_at ? '<span class="edited">直しました</span>' : ''}
          ${unread ? '<span class="unread">未読</span>' : ''}
          ${stats ? `<span class="muted">既読 ${stats.read} / ${stats.total}（${Math.round(stats.rate * 100)}%）</span>` : ''}
        </div>
      </a>`
  }

  // ---- トースト ----
  let toastTimer = null
  /** toast(文, { label, onClick })：2 つ目を渡すと「元に戻す」などのボタンを付ける（少し長く出す） */
  function toast(message, action) {
    const el = document.getElementById('toast')
    el.textContent = message
    el.classList.toggle('has-action', !!action)
    if (action) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'toast-action'
      b.textContent = action.label
      b.onclick = () => {
        el.classList.remove('show')
        action.onClick()
      }
      el.append(' ', b)
    }
    el.classList.add('show')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => el.classList.remove('show'), action ? 5000 : 2400)
  }

  // ---- 写真（プロトタイプでは見本の画像） ----
  /** 写真の代わりの見本の画像（SVG）。本番では期限付きの URL の写真を出す */
  function photoThumb(label, seed) {
    const colors = ['#dfe3e7', '#d3d9df', '#e6e8eb', '#cdd4db', '#d9dee3', '#e1e5e8']
    const c = colors[seed % colors.length]
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><rect width="160" height="120" fill="${c}"/><text x="80" y="66" font-size="18" text-anchor="middle" fill="#1d2329">${label}</text></svg>`
    return `<img class="photo" alt="写真：${esc(label)}" src="data:image/svg+xml,${encodeURIComponent(svg)}">`
  }
  /** 押すと拡大する写真（写真の機能定義書 6 章の「写真の表示」） */
  const photoButton = (label, seed) =>
    `<button type="button" class="photo-btn" data-action="photo-zoom" data-label="${esc(label)}" data-seed="${seed}" aria-label="写真「${esc(label)}」を拡大">${photoThumb(label, seed)}</button>`

  // ---- 確認ダイアログ ----
  /**
   * dialog({ title, body, ok, cancel, danger, onOk })
   * body は HTML。中のフォームの値は onOk(form) で受け取る。onOk が false を返すと閉じない。
   */
  function dialog(o) {
    let el = document.getElementById('dialog')
    if (!el) {
      el = document.createElement('div')
      el.id = 'dialog'
      document.body.appendChild(el)
    }
    el.innerHTML = `
      <div class="dialog-back" data-dialog="cancel"></div>
      <form class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" novalidate>
        <h2 id="dialog-title">${esc(o.title)}</h2>
        <div class="dialog-body">${o.body || ''}</div>
        <div class="dialog-error" role="alert"></div>
        <div class="dialog-actions">
          ${o.cancel === false ? '' : `<button type="button" class="btn-sub" data-dialog="cancel">${esc(o.cancel || 'キャンセル')}</button>`}
          ${(o.extra || []).map((x, i) => `<button type="button" class="btn-sub" data-dialog="extra" data-i="${i}">${esc(x.label)}</button>`).join('')}
          <button type="submit" class="btn-main ${o.danger ? 'danger' : ''}">${esc(o.ok || 'OK')}</button>
        </div>
      </form>`
    el.classList.add('open')
    const form = el.querySelector('form')
    const close = () => el.classList.remove('open')
    const fail = (msg) => {
      el.querySelector('.dialog-error').textContent = msg
    }
    el.querySelectorAll('[data-dialog="cancel"]').forEach((b) => (b.onclick = close))
    el.querySelectorAll('[data-dialog="extra"]').forEach(
      (b) =>
        (b.onclick = () => {
          if (o.extra[b.dataset.i].onClick(form, fail) !== false) close()
        }),
    )
    form.onsubmit = (e) => {
      e.preventDefault()
      e.stopPropagation()
      if (!o.onOk || o.onOk(form, fail) !== false) close()
    }
    const first = form.querySelector('input, textarea, select')
    ;(first || form.querySelector('[type=submit]')).focus()
  }
  const closeDialog = () => document.getElementById('dialog')?.classList.remove('open')

  // ---- 入力のモーダル（作成・編集の形を、今の画面の上に開く） ----
  /**
   * modal({ title, body, after })
   * body はフォームの HTML（ボタンは .form-actions の中に置くと、下に固定される）。
   * after(el) は中身を入れたあとに動く。入力を変えたあとに閉じようとすると、確かめてから閉じる。
   * 送った・保存したあとは closeModal() で閉じる（確かめない）。
   */
  function modal(o) {
    let el = document.getElementById('modal')
    if (!el) {
      el = document.createElement('div')
      el.id = 'modal'
      document.body.appendChild(el)
      el.addEventListener('input', () => (el.dataset.dirty = '1'))
      el.addEventListener('change', () => (el.dataset.dirty = '1'))
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-modal="close"]')) {
          e.preventDefault()
          requestCloseModal()
        }
      })
    }
    el.dataset.dirty = ''
    el.innerHTML = `
      <div class="modal-back" data-modal="close"></div>
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-head">
          <h2 id="modal-title">${esc(o.title)}</h2>
          <button type="button" class="icon-btn" data-modal="close" aria-label="閉じる">✕</button>
        </div>
        <div class="modal-body">${o.body}</div>
      </div>`
    el.classList.add('open')
    document.body.classList.add('modal-open')
    if (o.after) o.after(el)
    const first = el.querySelector(
      '.modal-body input:not([type=hidden]), .modal-body textarea, .modal-body select',
    )
    if (first) first.focus()
    return el
  }
  const isModalOpen = () => !!document.getElementById('modal')?.classList.contains('open')
  function closeModal() {
    const el = document.getElementById('modal')
    if (!el) return
    el.classList.remove('open')
    el.innerHTML = ''
    el.dataset.dirty = ''
    document.body.classList.remove('modal-open')
  }
  /** ✕・背景・Esc・キャンセル：入力を変えていれば、確かめてから閉じる */
  function requestCloseModal() {
    const el = document.getElementById('modal')
    if (!el || !el.classList.contains('open')) return
    if (!el.dataset.dirty) return closeModal()
    dialog({
      title: '入力した内容を捨てますか？',
      body: '<p>入力した内容は保存されません。閉じてよろしいですか？</p>',
      ok: '閉じる',
      cancel: '入力に戻る',
      danger: true,
      onOk: () => closeModal(),
    })
  }
  const isDialogOpen = () => !!document.getElementById('dialog')?.classList.contains('open')

  root.UI = {
    photoThumb,
    photoButton,
    dialog,
    closeDialog,
    isDialogOpen,
    modal,
    closeModal,
    requestCloseModal,
    isModalOpen,
    deptColor,
    scopeBadge,
    recordHref,
    recordHead,
    closedBanner,
    tabsFor,
    moreItemsFor,
    qaCount,
    talkCount,
    shell,
    eventCard,
    dayLabel,
    placeLine,
    attendanceBlock,
    announcementCard,
    toast,
    wrapLabel,
    CLUB_COLOR,
  }
})(window)
