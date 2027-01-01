/*
 * SCR-11 カレンダー（/calendar）
 * 決まり：calendar-contacts.md 5.3（月）・5.4（週）・5.5（日の一覧）・5.6（色と凡例）
 * URL：?view=month|week & d=選んだ日（YYYY-MM-DD）& scope=…（再読み込みしても変わらない）
 */
;(function (root) {
  'use strict'

  const { esc, icon, md, hm, addDays, startOfDay, sameDay, DAY, WEEKDAYS } = root.U
  const { dateOnly } = root.MockData
  const S = root.Store
  const UI = root.UI
  const App = root.App

  const parseDay = (s) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00`) : null)
  const eventsOnDay = (list, day) =>
    list.filter((e) => new Date(e.starts_at) < addDays(day, 1) && new Date(e.ends_at) > day)

  function calendar(ctx) {
    const u = ctx.user
    const view = ctx.query.view === 'week' ? 'week' : 'month'
    const today = startOfDay(ctx.now)
    const selected = parseDay(ctx.query.d) || today
    const body = view === 'week' ? weekView(ctx, selected) : monthView(ctx, selected)
    // 閉鎖した部門の記録（ctx.record）では「＋ 予定」を出さない
    const canCreate = !ctx.record && S.creatableScopes(u).length > 0
    return `
      ${ctx.record ? UI.recordHead(ctx.record, 'calendar') : ''}
      <div class="cal-bar">
        <div class="segmented small-seg" role="tablist">
          <a role="tab" class="${view === 'month' ? 'on' : ''}" href="${link(ctx, { view: 'month' })}">月</a>
          <a role="tab" class="${view === 'week' ? 'on' : ''}" href="${link(ctx, { view: 'week' })}">週</a>
        </div>
        ${canCreate ? `<button class="btn-main btn-inline" data-action="ev-new" data-d="${dateOnly(selected)}" data-dept="${ctx.scope && ctx.scope !== 'all' && ctx.scope !== 'club' ? ctx.scope : ''}">＋ 予定</button>` : ''}
      </div>
      ${body}`
  }

  /** 今の URL のクエリを引き継いだリンク */
  function link(ctx, patch) {
    const q = new URLSearchParams({ ...ctx.query, ...patch })
    return `#/calendar?${q.toString()}`
  }

  function legend(ctx, list) {
    if (ctx.scope !== 'all') return ''
    const depts = [...new Set(list.map((e) => e.department_id).filter((d) => d != null))]
    if (depts.length < 2) return ''
    return `<div class="legend">${depts
      .sort((a, b) => a - b)
      .map(
        (d) =>
          `<span><i class="dot" style="background:${UI.deptColor(d)}"></i>${esc(S.department(d).short)}</span>`,
      )
      .join('')}<span><b style="color:${UI.CLUB_COLOR}">★</b> 全体</span></div>`
  }

  // ---- 月の表示 ----
  function monthView(ctx, selected) {
    const first = new Date(selected.getFullYear(), selected.getMonth(), 1)
    const last = new Date(selected.getFullYear(), selected.getMonth() + 1, 0)
    const gridStart = addDays(first, -first.getDay())
    const gridEnd = addDays(last, 6 - last.getDay())
    const list = S.eventsBetween(ctx.user, ctx.scope, gridStart, addDays(gridEnd, 1))
    const prev = new Date(first.getFullYear(), first.getMonth() - 1, 1)
    const next = new Date(first.getFullYear(), first.getMonth() + 1, 1)
    const cells = []
    for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) {
      const evs = eventsOnDay(list, d)
      const active = evs.filter((e) => !e.canceled_at)
      let marks
      if (evs.length && !active.length) marks = '<span class="mark-x" title="中止">✕</span>'
      else {
        marks = active
          .slice(0, 3)
          .map((e) =>
            e.department_id == null
              ? `<b class="star" style="color:${UI.CLUB_COLOR}">★</b>`
              : `<i class="dot" style="background:${UI.deptColor(e.department_id)}"></i>`,
          )
          .join('')
        if (active.length > 3) marks += `<span class="more">+${active.length - 3}</span>`
        if (active.some((e) => e.place_mode === 'RAIN'))
          marks += `<span class="mark-rain">${icon('umbrella')}</span>`
      }
      const cls = [
        'cal-day',
        d.getMonth() !== first.getMonth() ? 'other' : '',
        sameDay(d, ctx.now) ? 'today' : '',
        sameDay(d, selected) ? 'selected' : '',
        d.getDay() === 0 ? 'sun' : d.getDay() === 6 ? 'sat' : '',
      ].join(' ')
      cells.push(
        `<a class="${cls}" href="${link(ctx, { d: dateOnly(d) })}" aria-label="${md(d.toISOString())} 予定 ${evs.length} 件"><span class="num">${d.getDate()}</span><span class="marks">${marks}</span></a>`,
      )
    }
    const dayEvents = eventsOnDay(list, selected)
    // 前後の月のはみ出した日は数えない
    const emptyMonth = !list.some(
      (e) => new Date(e.starts_at) < next && new Date(e.ends_at) > first,
    )
    const dayHtml = emptyMonth
      ? '<div class="empty-line">この月の予定はありません</div>'
      : `<h2 class="section-title">${md(selected.toISOString())}</h2>
        ${dayEvents.length ? dayEvents.map((e) => dayCard(ctx, e, selected)).join('') : '<div class="empty-line">予定はありません</div>'}`
    return `
      <div class="cal-nav">
        <a class="icon-btn" href="${link(ctx, { d: dateOnly(prev) })}" aria-label="前の月">‹</a>
        <strong>${first.getFullYear()}年${first.getMonth() + 1}月</strong>
        <a class="icon-btn" href="${link(ctx, { d: dateOnly(next) })}" aria-label="次の月">›</a>
      </div>
      ${legend(ctx, list)}
      <div class="cal-grid">
        ${WEEKDAYS.map((w, i) => `<div class="cal-head ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</div>`).join('')}
        ${cells.join('')}
      </div>
      <section class="section">
        ${dayHtml}
      </section>`
  }

  /** 日の一覧のカード：日をまたぐ予定は全体の期間と「n/m 日目」 */
  function dayCard(ctx, ev, day) {
    const multi = !sameDay(ev.starts_at, ev.ends_at)
    let when = `${hm(ev.starts_at)}〜${hm(ev.ends_at)}`
    if (multi) {
      const total = Math.round((startOfDay(ev.ends_at) - startOfDay(ev.starts_at)) / DAY) + 1
      const nth = Math.round((startOfDay(day) - startOfDay(ev.starts_at)) / DAY) + 1
      when = `${md(ev.starts_at)} ${hm(ev.starts_at)}〜${md(ev.ends_at)} ${hm(ev.ends_at)}（${nth}/${total} 日目）`
    }
    const canceled = !!ev.canceled_at
    return `
      <a class="card card-link event-card ${canceled ? 'canceled' : ''} ${ev.place_mode === 'RAIN' && !canceled ? 'is-rain' : ''}" href="#/events/${ev.id}">
        <div class="card-top">${UI.scopeBadge(ev.department_id)}${canceled ? '<span class="badge badge-canceled">中止</span>' : ''}<span class="when">${esc(when)}</span></div>
        <div class="card-title">${esc(ev.title)}</div>
        ${UI.placeLine(ev)}
      </a>`
  }

  // ---- 週の表示 ----
  const H_START = 6
  const H_END = 22
  const PX = 44 // 1 時間の高さ

  function weekView(ctx, selected) {
    const sunday = addDays(startOfDay(selected), -selected.getDay())
    const days = [...Array(7)].map((_, i) => addDays(sunday, i))
    const list = S.eventsBetween(ctx.user, ctx.scope, sunday, addDays(sunday, 7))
    const multi = list.filter((e) => !sameDay(e.starts_at, e.ends_at))
    const single = list.filter((e) => sameDay(e.starts_at, e.ends_at))

    const bands = multi
      .map((e) => {
        const s = Math.max(0, Math.round((startOfDay(e.starts_at) - sunday) / DAY))
        const en = Math.min(6, Math.round((startOfDay(e.ends_at) - sunday) / DAY))
        return `<a class="band ${e.canceled_at ? 'canceled' : ''}" style="grid-column:${s + 2} / ${en + 3};background:${UI.deptColor(e.department_id)}" href="#/events/${e.id}">${e.department_id == null ? '★ ' : ''}${esc(e.title)}</a>`
      })
      .join('')

    const cols = days
      .map((d) => {
        const evs = single
          .filter((e) => sameDay(e.starts_at, d))
          .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))
        // 重なる予定は横に並べる（列の番号を割り当てる）
        const lanes = []
        const placed = evs.map((e) => {
          let lane = lanes.findIndex((end) => end <= new Date(e.starts_at))
          if (lane < 0) lane = lanes.length
          lanes[lane] = new Date(e.ends_at)
          return { e, lane }
        })
        const width = 100 / Math.max(1, lanes.length)
        const blocks = placed
          .map(({ e, lane }) => {
            const s = new Date(e.starts_at)
            const en = new Date(e.ends_at)
            const top = Math.max(0, (s.getHours() + s.getMinutes() / 60 - H_START) * PX)
            const h = Math.max(22, ((en - s) / 3600000) * PX)
            return `<a class="block ${e.canceled_at ? 'canceled' : ''} ${e.place_mode === 'RAIN' && !e.canceled_at ? 'rain-block' : ''}" href="#/events/${e.id}"
              style="top:${top}px;height:${h}px;left:${lane * width}%;width:${width}%;background:${UI.deptColor(e.department_id)}"
              title="${esc(`${hm(e.starts_at)} ${e.title}`)}"><span class="block-time">${e.department_id == null ? '★' : ''}${hm(e.starts_at)}${e.place_mode === 'RAIN' && !e.canceled_at ? icon('umbrella') : ''}</span><span class="block-title">${esc(e.title)}</span></a>`
          })
          .join('')
        return `<div class="wk-col ${sameDay(d, ctx.now) ? 'today' : ''}" style="height:${(H_END - H_START) * PX}px">${blocks}</div>`
      })
      .join('')
    const hours = [...Array(H_END - H_START)]
      .map((_, i) => `<div class="wk-hour" style="height:${PX}px">${H_START + i}</div>`)
      .join('')
    return `
      <div class="cal-nav">
        <a class="icon-btn" href="${link(ctx, { d: dateOnly(addDays(sunday, -7)) })}" aria-label="前の週">‹</a>
        <strong>${md(sunday.toISOString())}〜${md(addDays(sunday, 6).toISOString())}</strong>
        <a class="icon-btn" href="${link(ctx, { d: dateOnly(addDays(sunday, 7)) })}" aria-label="次の週">›</a>
      </div>
      ${legend(ctx, list)}
      <div class="week">
        <div class="wk-head"><div></div>${days.map((d) => `<a class="wk-day ${sameDay(d, ctx.now) ? 'today' : ''} ${d.getDay() === 0 ? 'sun' : ''}" href="${link(ctx, { view: 'month', d: dateOnly(d) })}">${WEEKDAYS[d.getDay()]}<br><b>${d.getDate()}</b></a>`).join('')}</div>
        ${multi.length ? `<div class="wk-multi"><div class="wk-label">複数日</div>${bands}</div>` : ''}
        <div class="wk-body"><div class="wk-hours">${hours}</div>${cols}</div>
      </div>
      <p class="muted small">帯を押すと予定の詳細を開きます。日付を押すと月の表示に戻ります。</p>`
  }

  App.route('/calendar', { title: 'カレンダー', scope: true, records: true, render: calendar })
})(window)
