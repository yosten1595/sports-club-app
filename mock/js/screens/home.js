/*
 * SCR-10 ホーム（/、事務局は /home）と SCR-50 全体の状況（/admin）
 * 決まり：calendar-contacts.md 5.7（次の予定）、attendance.md 5.7（出欠ボタン）、
 *         announcement.md 5.10（ホームの連絡）、dashboard.md 5 章（全体の状況）
 */
;(function (root) {
  'use strict'

  const { esc, md, hm, mdhm, addDays, startOfDay, sameDay, waited, DAY } = root.U
  const S = root.Store
  const UI = root.UI
  const App = root.App

  // ---- SCR-10 ホーム ----
  function homeBody(ctx) {
    const u = ctx.user
    const now = ctx.now
    const today = startOfDay(now)
    const scope = ctx.scope
    const parts = []

    if (S.isOffice(u)) parts.push(officeToggle('home'))

    // 1. 未読の緊急連絡（範囲に関係なく、いちばん上）
    const urgent = S.unreadAnnouncements(u).filter((a) => a.is_urgent)
    if (urgent.length) {
      parts.push(
        section(
          '緊急の連絡',
          urgent.map((a) => UI.announcementCard(ctx, a)).join(''),
          'urgent-section',
        ),
      )
    }

    // 2. 次の予定：今日から 7 日、終わりが今より後のものを 5 件まで（中止も出す）
    const events = S.eventsBetween(u, scope, now, addDays(today, 7)).slice(0, 5)
    const eventsHtml = events.length
      ? events.map((ev) => UI.eventCard(ctx, ev)).join('')
      : '<div class="empty-line">次の予定はありません</div>'
    parts.push(
      section(
        '次の予定',
        `${eventsHtml}<a class="more-link" href="#/calendar${scopeQs(ctx)}">カレンダーで見る →</a>`,
      ),
    )

    // 3. 指導者・事務局：自分が送った連絡の既読（7 日以内）
    if (S.hasRole(u, 'COACH') || S.isOffice(u)) {
      const sent = S.db()
        .announcements.filter((a) => a.sender_id === u.id && now - new Date(a.created_at) < 7 * DAY)
        .filter((a) => !S.isClosedDept(a.department_id)) // 閉鎖した部門の連絡は、既読を数えない
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, 3) // 新しい順に 3 件まで（announcement.md 5.10）
      if (sent.length) {
        parts.push(
          section(
            '自分が送った連絡',
            sent
              .map((a) => {
                const st = S.readStats(a)
                return `<a class="row-link" href="#/announcements/${a.id}">${UI.scopeBadge(a.department_id)} ${esc(a.title)}<span class="muted">未読 ${st.total - st.read} 人（既読 ${Math.round(st.rate * 100)}%）</span></a>`
              })
              .join(''),
          ),
        )
      }
    }

    // 4. 未読の連絡（緊急でないもの。範囲で絞る）
    const unread = S.unreadAnnouncements(u, scope).filter((a) => !a.is_urgent)
    parts.push(
      section(
        `未読の連絡 (${unread.length})`,
        (unread.length
          ? unread
              .slice(0, 5)
              .map((a) => UI.announcementCard(ctx, a))
              .join('')
          : '<div class="empty-line">未読の連絡はありません</div>') +
          (unread.length > 5
            ? `<a class="more-link" href="#/announcements?f=unread${scopeQs(ctx).replace('?', '&')}">すべて見る（未読だけ） →</a>`
            : `<a class="more-link" href="#/announcements${scopeQs(ctx)}">連絡の一覧へ →</a>`),
      ),
    )
    return parts.join('')
  }

  const scopeQs = (ctx) => (ctx.scope && ctx.scope !== 'all' ? `?scope=${ctx.scope}` : '')

  function section(title, body, cls = '') {
    return `<section class="section ${cls}"><h2 class="section-title">${esc(title)}</h2>${body}</section>`
  }

  function officeToggle(active) {
    return `<div class="segmented" role="tablist">
      <a role="tab" class="${active === 'admin' ? 'on' : ''}" href="#/admin">全体の状況</a>
      <a role="tab" class="${active === 'home' ? 'on' : ''}" href="#/home">自分のホーム</a>
    </div>`
  }

  App.route('/', { title: 'ホーム', scope: true, render: homeBody })
  App.route('/home', {
    title: '自分のホーム',
    scope: true,
    allow: (u) => S.isOffice(u),
    render: homeBody,
  })

  App.action('answer', (el) => {
    const u = S.currentUser()
    const ev = S.event(Number(el.dataset.event))
    const person = S.user(Number(el.dataset.person))
    // 本番ではサーバーが「答えられる人か」を確かめる（違えば 404）
    if (!ev || !person || !S.answerablePeople(u, ev).some((p) => p.id === person.id)) return
    if (!S.canAnswer(ev)) return UI.toast('この予定はもう答えられません')
    S.answer(ev, person.id, el.dataset.status, u)
    const club = ev.department_id == null
    const label =
      el.dataset.status === 'PRESENT' ? (club ? '参加' : '出席') : club ? '不参加' : '欠席'
    UI.toast(
      `${person.id === u.id ? '自分' : `${person.given_name}さん`}の出欠を「${label}」にしました`,
    )
    App.render()
  })

  // ---- SCR-50 全体の状況 ----
  function dashboard(ctx) {
    const u = ctx.user
    const now = ctx.now
    const today = startOfDay(now)
    const depts = S.activeDepartments()
    const left = []
    const right = []

    // 1. 自分あての緊急連絡（0 件なら欄ごと出さない）
    const urgent = S.unreadAnnouncements(u).filter((a) => a.is_urgent)
    if (urgent.length) {
      left.push(
        section(
          '🚨 自分あての緊急連絡',
          urgent
            .map(
              (a) =>
                `<a class="row-link urgent-row" href="#/announcements/${a.id}">🔴 緊急：${esc(a.title)}（${a.department_id ? esc(S.department(a.department_id).short) : '★全体'}）→</a>`,
            )
            .join(''),
          'urgent-section',
        ),
      )
    }

    // 2. 対応が必要なこと：未対応の通報・送れなかった通知・未回答の質問（部門ごとの件数・最長の待ち時間）・
    //    問い合わせ（dashboard.md 5.2）。0 件の行は出さない。通報・質問の中身は出さない
    const todo = []
    const openReports = S.reports(u, 'OPEN')
    if (openReports.length) {
      const doing = S.reports(u, 'IN_PROGRESS').length
      const oldest = openReports[openReports.length - 1]
      todo.push(
        `<a class="row-link" href="#/admin/reports">🚩 未対応の通報 ${openReports.length} 件（${mdhm(oldest.created_at)} から${doing ? `。対応中 ${doing} 件` : ''}）→</a>`,
      )
    }
    const failures = S.notificationFailures(u)
    if (failures.length)
      todo.push(
        `<a class="row-link" href="#/admin/notification-failures">📭 送れなかった通知 ${failures.length} 件 →</a>`,
      )
    const waitingQ = S.inbox(u, 'all', 'waiting')
    if (waitingQ.length) {
      const byDept = depts
        .map((d) => [d.short, waitingQ.filter((q) => q.department_id === d.id).length])
        .filter(([, n]) => n)
        .map(([name, n]) => `${name} ${n}`)
        .join('、')
      todo.push(
        `<a class="row-link" href="#/qa?tab=inbox">❓ 未回答の質問 ${waitingQ.length} 件（${esc(byDept)}。最長 ${esc(waited(waitingQ[0].last_posted_at, now))}）→</a>`,
      )
    }
    const waitingO = S.officeInbox(u, 'waiting')
    if (waitingO.length) {
      todo.push(
        `<a class="row-link" href="#/qa?tab=office">✉ 未回答の問い合わせ ${waitingO.length} 件（最長 ${esc(waited(waitingO[0].last_posted_at, now))}）→</a>`,
      )
    }
    left.push(
      section(
        '⚠ 対応が必要',
        todo.join('') || '<div class="empty-line">対応が必要なことはありません</div>',
      ),
    )

    // 3. 今日の活動：クラブ全体と部門ごとに 1 行（予定がなくても行を出す）
    const todays = S.db().events.filter(
      (e) => new Date(e.starts_at) < addDays(today, 1) && new Date(e.ends_at) > today,
    )
    const rows = [null, ...depts.map((d) => d.id)].map((deptId) => {
      const list = todays
        .filter((e) => e.department_id === deptId)
        .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))
      const name = deptId == null ? '★全体' : S.department(deptId).short
      const items = list.length
        ? list.map((e) => todayItem(e, now, today)).join('')
        : '<span class="muted">予定なし</span>'
      return `<div class="dash-row"><div class="dash-dept" style="color:${UI.deptColor(deptId)}">${esc(name)}</div><div class="dash-items">${items}</div></div>`
    })
    left.push(section('今日の活動', rows.join('')))

    // 4. 今週の活動：明日から 6 日後まで、日ごと
    const week = []
    for (let i = 1; i <= 6; i++) {
      const day = addDays(today, i)
      const list = S.db()
        .events.filter((e) => new Date(e.starts_at) < addDays(day, 1) && new Date(e.ends_at) > day)
        .filter((e) => e.department_id == null || depts.some((d) => d.id === e.department_id))
        .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))
      if (!list.length) continue
      week.push(
        `<div class="dash-row"><div class="dash-day">${md(day.toISOString())}</div><div class="dash-items">${list
          .map((e) => weekItem(e, day))
          .join('')}</div></div>`,
      )
    }
    right.push(
      section(
        '今週の活動',
        week.length ? week.join('') : '<div class="empty-line">今週の予定はありません</div>',
      ),
    )

    // 5. 未読の多い連絡：7 日以内、24 時間たって既読 7 割未満（緊急はすぐ）。低い順に 5 件
    const low = S.db()
      .announcements.filter((a) => now - new Date(a.created_at) < 7 * DAY)
      .filter((a) => a.department_id == null || depts.some((d) => d.id === a.department_id))
      .map((a) => ({ a, st: S.readStats(a) }))
      .filter(
        ({ a, st }) =>
          st.total > 0 && st.rate < 0.7 && (a.is_urgent || now - new Date(a.created_at) >= DAY),
      )
      .sort((x, y) => x.st.rate - y.st.rate || new Date(x.a.created_at) - new Date(y.a.created_at))
    const lowHtml = low.length
      ? low
          .slice(0, 5)
          .map(
            ({ a, st }) =>
              `<a class="row-link" href="#/announcements/${a.id}">${a.is_urgent ? '🔴 ' : ''}${esc(a.title)}（${a.department_id ? esc(S.department(a.department_id).short) : '★全体'}）${md(a.created_at)}<span class="muted">既読 ${st.read} / ${st.total}（${Math.round(st.rate * 100)}%）</span></a>`,
          )
          .join('') +
        (low.length > 5
          ? `<div class="muted">ほか ${low.length - 5} 件 <a href="#/announcements">連絡の一覧を見る</a></div>`
          : '')
      : '<div class="empty-line">未読の多い連絡はありません</div>'
    right.push(section('未読の多い連絡（7 日以内）', lowHtml))

    // 6. 使えない施設：今日から今週の予定がある施設の「使えない」状況（0 件なら欄ごと出さない）
    const blocked = S.db()
      .place_statuses.filter((s) => s.stage === 'UNAVAILABLE' && !s.resolved_at)
      .map((s) => {
        const evs = S.db()
          .events.filter((e) => !e.canceled_at && S.currentPlace(e).id === s.place_id)
          .filter(
            (e) => new Date(e.starts_at) >= today && new Date(e.starts_at) < addDays(today, 7),
          )
          // 予定の日が状況の期間に重なるものだけ（dashboard.md 5.6）
          .filter((e) =>
            S.statusesForEvent(s.place_id, e.starts_at, e.ends_at).some((x) => x.id === s.id),
          )
          .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))
        return { s, evs }
      })
      .filter((x) => x.evs.length)
    if (blocked.length) {
      right.push(
        section(
          '使えない施設',
          blocked
            .map(({ s, evs }) => {
              const e = evs[0]
              const who = e.department_id ? S.department(e.department_id).short : '★全体'
              return `<a class="row-link" href="#/places/${s.place_id}">✖ ${esc(S.place(s.place_id).name)} ${esc(s.body)}<span class="muted">${esc(who)} ${md(e.starts_at)}${evs.length > 1 ? ` ほか ${evs.length - 1} 件` : ''} →</span></a>`
            })
            .join(''),
        ),
      )
    }

    return `
      ${officeToggle('admin')}
      <div class="dash-time">${hm(now.toISOString())} 時点 <button class="btn-sub" data-action="refresh">更新</button></div>
      <div class="dash-grid"><div>${left.join('')}</div><div>${right.join('')}</div></div>`
  }

  function todayItem(e, now, today) {
    const canceled = !!e.canceled_at
    const ended = new Date(e.ends_at) < now
    const p = S.currentPlace(e)
    const rain = e.place_mode === 'RAIN' && e.place_rain_id
    const multiDay = !sameDay(e.starts_at, e.ends_at)
    let time = hm(e.starts_at)
    let nth = ''
    if (multiDay) {
      const total = Math.round((startOfDay(e.ends_at) - startOfDay(e.starts_at)) / DAY) + 1
      const n = Math.round((today - startOfDay(e.starts_at)) / DAY) + 1
      if (n > 1) time = '終日'
      nth = `（${n}/${total} 日目）`
    }
    let att = ''
    if (e.attendance_required && !canceled) {
      const c = S.attendanceCounts(e)
      att = `<span class="muted">出席 ${c.PRESENT} / 欠席 ${c.ABSENT} / 未回答 ${c.NONE}</span>`
    }
    return `<a class="dash-item ${canceled ? 'canceled' : ''} ${ended ? 'ended' : ''}" href="#/events/${e.id}">
      <span class="${canceled ? 'strike' : ''}">${time}〜 ${esc(e.title)}${nth}</span>
      ${canceled ? '<span class="badge badge-canceled">中止</span>' : ''}
      ${rain ? `<span class="rain">☂ ${esc(p.name)}（雨天時の場所に切り替え済み）</span><span class="muted">通常：<s>${esc(S.place(e.place_normal_id).name)}</s></span>` : `<span>📍 ${esc(p.name)}</span>`}
      ${att}
    </a>`
  }

  function weekItem(e, day) {
    const who = e.department_id ? S.department(e.department_id).short : '★全体'
    const canceled = !!e.canceled_at
    const first = sameDay(e.starts_at, day)
    let att = ''
    if (e.attendance_required && !canceled)
      att = ` <span class="muted">未回答 ${S.attendanceCounts(e).NONE}</span>`
    return `<a class="dash-item ${canceled ? 'canceled' : ''}" href="#/events/${e.id}"><span style="color:${UI.deptColor(e.department_id)}">${esc(who)}</span> <span class="${canceled ? 'strike' : ''}">${first ? hm(e.starts_at) : '終日'} ${esc(e.title)}</span>${canceled ? ' <span class="badge badge-canceled">中止</span>' : ''}${att}</a>`
  }

  App.route('/admin', { title: '全体の状況', allow: (u) => S.isOffice(u), render: dashboard })
  App.action('refresh', () => {
    App.render()
    UI.toast('最新の状況にしました')
  })
})(window)
