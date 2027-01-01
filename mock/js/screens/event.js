/*
 * SCR-12 予定の詳細（/events/:id）と SCR-13 予定の登録・編集（カレンダーの「＋ 予定」・詳細の「編集」から、モーダルで開く）
 * 決まり：schedule.md 5 章、attendance.md 5 章、画面設計書 SCR-12・SCR-13
 */
;(function (root) {
  'use strict'

  const { esc, icon, md, mdhm, addDays, startOfDay } = root.U
  const { dateOnly } = root.MockData
  const S = root.Store
  const UI = root.UI
  const App = root.App

  const mapUrl = (address) =>
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`

  // ---- SCR-12 予定の詳細 ----
  function detail(ctx) {
    const ev = S.event(Number(ctx.params.id))
    const u = ctx.user
    // 見られない予定は 404（ほかの部門にどんな予定があるかを知らせない）
    if (!ev || !S.canSeeEvent(u, ev)) return null
    const now = ctx.now
    const canceled = !!ev.canceled_at
    const manage = S.canManageEvent(u, ev)
    const editable = S.canEditEvent(u, ev, now)
    const closed = S.isClosedDept(ev.department_id)
    const parts = [UI.closedBanner(ev.department_id)]

    if (canceled) parts.push('<div class="banner canceled-banner">この予定は中止になりました</div>')
    parts.push(`
      <div class="detail-head">
        <div class="card-top">${UI.scopeBadge(ev.department_id)}${canceled ? '<span class="badge badge-canceled">中止</span>' : ''}</div>
        <h2 class="detail-title ${canceled ? 'strike' : ''}">${esc(ev.title)}</h2>
        <div class="detail-when ${canceled ? 'strike' : ''}">${esc(S.eventWhen(ev))}</div>
        ${ev.note ? `<div class="detail-note">${esc(ev.note)}</div>` : ''}
      </div>`)

    // 場所の欄（schedule.md 5.10）
    parts.push(
      section(
        '場所',
        placeBlock(ctx, ev, ev.place_normal_id, '通常時', manage) +
          (ev.place_rain_id
            ? placeBlock(ctx, ev, ev.place_rain_id, '雨天時', manage, icon('umbrella'))
            : '<div class="muted small">雨天時の場所は登録されていません</div>'),
      ),
    )

    // 参加者に連絡する：中止でなく、終わりの日の 23:59 まで（終わったあとも、その日のうちは送れる。announcement.md 5.13）
    const participants = S.canContactParticipants(u, ev, now)
      ? `<button class="btn-sub" data-action="ann-participants" data-event="${ev.id}">参加者に連絡する</button>`
      : ''
    // 操作（変えられる人だけ。終わった予定には出さない）
    if (editable) {
      const btns = []
      if (!canceled) {
        if (ev.place_mode === 'RAIN') {
          btns.push(
            `<button class="btn-wide" data-action="ev-place" data-id="${ev.id}" data-mode="NORMAL">通常時の場所に戻す</button>`,
          )
        } else {
          btns.push(
            `<button class="btn-wide rain-btn" data-action="ev-place" data-id="${ev.id}" data-mode="RAIN" ${ev.place_rain_id ? '' : 'disabled'}>${icon('umbrella')}雨天時の場所に切り替える</button>`,
          )
          if (!ev.place_rain_id)
            btns.push(
              '<div class="muted small">雨天時の場所が登録されていません（編集から登録）</div>',
            )
        }
      }
      btns.push(`<div class="btn-row">
        <button class="btn-sub" data-action="ev-edit" data-id="${ev.id}">編集</button>
        ${canceled ? `<button class="btn-sub" data-action="ev-uncancel" data-id="${ev.id}">中止を取り消す</button>` : `<button class="btn-sub danger" data-action="ev-cancel" data-id="${ev.id}">中止にする</button>`}
        ${participants}
      </div>`)
      parts.push(`<div class="section">${btns.join('')}</div>`)
    } else if (manage && !closed && S.ended(ev, now)) {
      parts.push(
        `<div class="muted small section">終わった予定は、変える・中止することができません（記録として残します）。${participants ? '終わりの日のうちは、参加者に連絡できます。' : ''}</div>`,
      )
      if (participants) parts.push(`<div class="section btn-row">${participants}</div>`)
    }

    // 出欠の欄
    if (ev.attendance_required) parts.push(attendanceSection(ctx, ev))

    // 予定の変更の連絡
    const anns = S.db()
      .announcements.filter((a) => a.event_id === ev.id && S.canSeeAnnouncement(u, a))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    if (anns.length)
      parts.push(section('この予定の連絡', anns.map((a) => UI.announcementCard(ctx, a)).join('')))
    return parts.join('')
  }

  function section(title, body) {
    return `<section class="section"><h2 class="section-title">${esc(title)}</h2>${body}</section>`
  }

  function placeBlock(ctx, ev, placeId, label, manage, mark = '') {
    const p = S.place(placeId)
    const current = S.currentPlace(ev).id === placeId
    const photos = S.db().place_images.filter((i) => i.place_id === placeId)
    // 施設の状況は、事務局・指導者だけに出す（保護者・生徒・会員には出さない）
    const statuses = manage ? S.statusesForEvent(placeId, ev.starts_at, ev.ends_at) : []
    return `
      <div class="place-box ${current ? 'current' : ''}">
        <div class="place-label">${mark}${esc(label)}${current ? ' <span class="now-tag">← 今はこちら</span>' : ''}</div>
        <div class="place-name">${esc(p.name)}${p.retired_at ? '（使用停止）' : ''}</div>
        <div class="place-addr">${esc(p.address)} <a href="${mapUrl(p.address)}" target="_blank" rel="noopener">地図で開く</a></div>
        ${p.note ? `<div class="muted small">${esc(p.note)}</div>` : ''}
        ${photos.length ? `<div class="photos">${photos.map((i) => UI.photoThumb(i.label, i.id)).join('')}</div>` : ''}
        ${statuses.map((s) => `<div class="status-line ${s.stage === 'UNAVAILABLE' ? 'ng' : 'warn'}">${S.statusLabel(s.stage)}：${esc(s.body)}</div>`).join('')}
      </div>`
  }

  function attendanceSection(ctx, ev) {
    const u = ctx.user
    const now = ctx.now
    const parts = []
    if (ev.attendance_deadline)
      parts.push(`<div class="muted">回答期限 ${mdhm(ev.attendance_deadline)}</div>`)
    // 自分・子のボタン（ホームと同じ部品）。メモは答えたあとに書ける
    const people = S.answerablePeople(u, ev)
    if (people.length) {
      parts.push(UI.attendanceBlock(ctx, ev, { counts: false }))
      const memos = people
        .map((p) => {
          const a = S.attendance(ev.id, p.id)
          if (!a || !a.status) return ''
          const who = p.id === u.id ? '自分' : p.given_name
          return `<div class="memo-row"><span class="muted">${esc(who)}のメモ：</span>${a.memo ? esc(a.memo) : '<span class="muted">なし</span>'}
            ${S.canAnswer(ev, now) ? `<button class="link" data-action="ev-memo" data-id="${ev.id}" data-person="${p.id}">メモを書く</button>` : ''}</div>`
        })
        .join('')
      if (memos) parts.push(`<div class="memos">${memos}</div>`)
      if (!S.canAnswer(ev, now) && !ev.canceled_at)
        parts.push('<div class="muted small">予定が始まったので、出欠は変えられません。</div>')
    }
    // 集計（事務局と、部門の予定ならその部門の指導者）
    if (S.canSeeCounts(u, ev)) {
      const { groups, gone } = S.attendanceList(ev)
      const label = ev.department_id == null ? ['参加', '不参加'] : ['出席', '欠席']
      const row = ({ user: t, a }, none) => {
        if (none) {
          const gs = S.guardians(t).map((g) => g.name)
          return `<li><b>${esc(t.name)}</b>${gs.length ? `<span class="muted">保護者：${esc(gs.join('・'))}</span>` : ''}${a && a.previous_status ? `<span class="muted">前の回答：${a.previous_status === 'PRESENT' ? label[0] : label[1]}</span>` : ''}</li>`
        }
        const by = S.user(a.answered_by)
        const byText =
          a.answered_by === t.id ? '本人が回答' : `保護者（${by ? by.name : ''}）が回答`
        return `<li><b>${esc(t.name)}</b><span class="muted">${esc(byText)} ${mdhm(a.answered_at)}</span>${S.isLate(a, ev) ? '<span class="badge badge-late">期限の後</span>' : ''}${a.memo ? `<div class="memo">メモ：${esc(a.memo)}</div>` : ''}</li>`
      }
      const g = (key, title, none) =>
        `<details ${key === 'NONE' ? 'open' : ''}><summary>${title}（${groups[key].length}）</summary><ul class="att-list">${groups[key].map((x) => row(x, none)).join('') || '<li class="muted">いません</li>'}</ul></details>`
      parts.push(`
        <div class="att-summary">
          <div class="att-counts big">${label[0]} ${groups.PRESENT.length} / ${label[1]} ${groups.ABSENT.length} / 未回答 ${groups.NONE.length}</div>
          ${g('NONE', '未回答の人', true)}${g('PRESENT', `${label[0]}の人`)}${g('ABSENT', `${label[1]}の人`)}
          ${gone.length ? `<div class="muted small">対象でなくなった人の回答 ${gone.length} 件</div>` : ''}
          <div class="muted small">指導者・事務局は、ほかの人の出欠を代わりに入れられません。</div>
        </div>`)
    }
    return section('出欠', parts.join(''))
  }

  // 確認ダイアログの共通の中身：ひとこと（任意）と写真
  const commentField = `<label class="field">ひとこと（任意・500 文字まで）<textarea name="comment" maxlength="500" rows="3"></textarea></label>
    <div class="muted small">写真を 4 枚まで付けられます（プロトタイプでは省略）</div>`

  function guard(el) {
    const u = S.currentUser()
    const ev = S.event(Number(el.dataset.id))
    if (!ev || !S.canEditEvent(u, ev)) {
      UI.toast('この予定は変えられません')
      return null
    }
    return { u, ev }
  }
  const audience = (ev, u) =>
    `${S.audienceLabel(ev.department_id)}（${S.recipientIds(ev.department_id, u.id).length} 人）`

  App.action('ev-place', (el) => {
    const g = guard(el)
    if (!g) return
    const { u, ev } = g
    const rain = el.dataset.mode === 'RAIN'
    const to = S.place(rain ? ev.place_rain_id : ev.place_normal_id)
    UI.dialog({
      title: rain ? '雨天時の場所に切り替える' : '通常時の場所に戻す',
      body: `<p>場所を<b>${esc(to.name)}</b>に変えて、${esc(audience(ev, u))}に知らせます。よろしいですか？</p>${commentField}`,
      ok: rain ? '切り替えて知らせる' : '戻して知らせる',
      onOk: (form) => {
        S.switchPlace(ev, el.dataset.mode, u, form.comment.value.trim())
        UI.toast(
          rain
            ? '雨天時の場所に切り替えて、連絡を送りました'
            : '通常時の場所に戻して、連絡を送りました',
        )
        App.render()
      },
    })
  })
  App.action('ev-cancel', (el) => {
    const g = guard(el)
    if (!g) return
    const { u, ev } = g
    UI.dialog({
      title: '予定を中止する',
      body: `<p>${esc(md(ev.starts_at))} ${esc(ev.title)}を中止し、${esc(audience(ev, u))}に知らせます。予定は「中止」の印を付けて残ります。</p>${commentField}`,
      ok: '中止して知らせる',
      danger: true,
      onOk: (form) => {
        S.cancelEvent(ev, u, form.comment.value.trim())
        UI.toast('中止にして、連絡を送りました')
        App.render()
      },
    })
  })
  App.action('ev-uncancel', (el) => {
    const g = guard(el)
    if (!g) return
    const { u, ev } = g
    UI.dialog({
      title: '中止を取り消す',
      body: `<p>${esc(md(ev.starts_at))} ${esc(ev.title)}を予定どおり行うことにして、${esc(audience(ev, u))}に知らせます。出欠の回答は残ります。</p>${commentField}`,
      ok: '取り消して知らせる',
      onOk: (form) => {
        S.uncancelEvent(ev, u, form.comment.value.trim())
        UI.toast('中止を取り消して、連絡を送りました')
        App.render()
      },
    })
  })
  App.action('ev-memo', (el) => {
    const u = S.currentUser()
    const ev = S.event(Number(el.dataset.id))
    const person = S.user(Number(el.dataset.person))
    if (!ev || !person || !S.answerablePeople(u, ev).some((p) => p.id === person.id)) return
    const a = S.attendance(ev.id, person.id)
    UI.dialog({
      title: `${person.id === u.id ? '自分' : `${person.given_name}さん`}の出欠のメモ`,
      body: `<label class="field">事情（例：1 日目だけ出ます、30 分遅れます）<textarea name="memo" maxlength="200" rows="3">${esc(a && a.memo ? a.memo : '')}</textarea></label>`,
      ok: '保存',
      onOk: (form) => {
        S.setMemo(ev, person.id, form.memo.value.trim(), u)
        UI.toast('メモを保存しました')
        App.render()
      },
    })
  })

  // ---- SCR-13 予定の登録・編集 ----
  function formScreen(ctx) {
    const u = ctx.user
    const editing = ctx.params.id ? S.event(Number(ctx.params.id)) : null
    if (ctx.params.id && (!editing || !S.canEditEvent(u, editing, ctx.now))) return null
    const scopes = S.creatableScopes(u)
    const d0 = editing
      ? dateOnly(editing.starts_at)
      : ctx.query.d && ctx.query.d >= dateOnly(ctx.now)
        ? ctx.query.d
        : dateOnly(addDays(ctx.now, 1))
    const multiDay = editing ? dateOnly(editing.starts_at) !== dateOnly(editing.ends_at) : false
    const deptQ = Number(ctx.query.dept)
    const deptDefault = editing
      ? editing.department_id
      : scopes.includes(deptQ)
        ? deptQ
        : (scopes.find((s) => s != null) ?? scopes[0])
    let daysBefore = 1
    let deadlineTime = '21:00'
    if (editing && editing.attendance_deadline) {
      const dl = new Date(editing.attendance_deadline)
      daysBefore = Math.round((startOfDay(editing.starts_at) - startOfDay(dl)) / 86400000)
      deadlineTime = S.hm2(editing.attendance_deadline)
    }
    const v = {
      department_id: deptDefault,
      title: editing ? editing.title : '練習',
      start: editing ? S.hm2(editing.starts_at) : '17:00',
      end: editing ? S.hm2(editing.ends_at) : '18:30',
      endDate: editing
        ? dateOnly(editing.ends_at)
        : dateOnly(addDays(new Date(`${d0}T00:00:00`), 1)),
      place_normal_id: editing ? editing.place_normal_id : null,
      place_rain_id: editing ? editing.place_rain_id : null,
      attendance_required: editing ? editing.attendance_required : true,
      daysBefore,
      deadlineTime,
    }
    const ongoing = editing && new Date(editing.starts_at) < ctx.now
    return `
      <form class="form ev-form" data-form="event" data-live="event" data-id="${editing ? editing.id : ''}" novalidate>
        ${editing && editing.canceled_at ? '<div class="notice">中止の予定です。直しても知らせません（場所を直してから中止を取り消す、などに使います）。</div>' : ''}
        ${ongoing ? '<div class="notice">行っている途中の予定です。帰りの時刻が変わることは「参加者に連絡する」で知らせてください。</div>' : ''}
        <label class="field">範囲
          ${
            editing
              ? `<div class="fixed">${UI.scopeBadge(editing.department_id)} <span class="muted">（登録したあとは変えられません）</span></div>`
              : `<select name="scope">${scopes.map((s) => `<option value="${s == null ? 'club' : s}" ${s === v.department_id ? 'selected' : ''}>${s == null ? 'クラブ全体' : esc(S.department(s).name)}</option>`).join('')}</select>`
          }
          <span class="field-error" data-for="scope"></span>
        </label>
        <label class="field">題名<input name="title" maxlength="50" value="${esc(v.title)}"><span class="field-error" data-for="title"></span></label>

        <div class="field">
          <label class="check"><input type="checkbox" name="multiDay" ${multiDay ? 'checked' : ''}> 日をまたぐ（合宿など。14 日まで）</label>
        </div>
        <div class="field">
          <span class="field-label">日付</span>
          <input type="hidden" name="dates" value="">
          <div class="date-add">
            <input type="date" name="dateInput" value="${d0}" aria-label="日付">
            ${editing ? '' : '<button type="button" class="btn-sub add-date" data-action="ev-add-date">＋ 日付を足す</button>'}
          </div>
          <div class="chips" data-chips></div>
          ${editing ? '' : '<div class="muted small multi-hint">「＋ 日付を足す」を押すと、同じ時刻・場所の予定が日付の数だけできます（31 日分まで）</div>'}
          <span class="field-error" data-for="dates"></span>
        </div>
        <div class="field end-date-field">
          <label>終わりの日<input type="date" name="endDate" value="${v.endDate}"></label>
          <span class="field-error" data-for="endDate"></span>
        </div>
        <div class="field time-row">
          <label>開始<input type="time" name="start" value="${v.start}"></label>
          <span>〜</span>
          <label>終了<input type="time" name="end" value="${v.end}"></label>
        </div>
        <span class="field-error" data-for="time"></span>

        ${placeField('placeNormal', '通常時の場所', v.place_normal_id, true)}
        ${placeField('placeRain', '雨天時の場所', v.place_rain_id, false)}
        <div class="muted small">一覧にない場合は事務局に登録を依頼してください</div>

        <div class="field">
          <label class="check"><input type="checkbox" name="attendance" ${v.attendance_required ? 'checked' : ''}> 出欠を取る</label>
          <div class="deadline-row">回答期限：予定の
            <select name="daysBefore">${[...Array(15)].map((_, i) => `<option value="${i}" ${i === v.daysBefore ? 'selected' : ''}>${i === 0 ? '当日' : `${i} 日前`}</option>`).join('')}</select>
            の <input type="time" name="deadlineTime" value="${v.deadlineTime}">
          </div>
          <span class="field-error" data-for="deadline"></span>
        </div>
        <div class="form-actions"><button type="button" class="btn-sub" data-modal="close">キャンセル</button><button class="btn-main" type="submit">${editing ? '保存' : '登録'}</button></div>
      </form>`
  }

  function placeField(name, label, selectedId, required) {
    return `<div class="field place-field" data-place-field="${name}">
      <span class="field-label">${label}${required ? '' : '（任意）'}</span>
      <input type="search" class="place-filter" data-filter-for="${name}" placeholder="名前・呼び名で絞り込む（例：市民）" aria-label="${label}を絞り込む">
      <select name="${name}" data-selected="${selectedId || ''}"></select>
      <div class="place-warn" data-warn-for="${name}"></div>
      <span class="field-error" data-for="${name}"></span>
    </div>`
  }

  /**
   * 登録する日（登録のときだけ）：「＋ 日付を足す」で決めた日と、日付の欄に今入っている日を合わせたもの。
   * 欄の日も必ず入れるので、欄を変えただけでもその日で登録される
   */
  const fixedDates = (form) => form.dates.value.split(',').filter(Boolean)
  const pickedDates = (form) =>
    [...new Set([...fixedDates(form), form.dateInput.value])].filter(Boolean).sort()
  const dayText = (d) => md(`${d}T00:00:00`)

  /** フォームの今の値 */
  function readForm(form) {
    const scopeEl = form.querySelector('[name=scope]')
    const editing = form.dataset.id ? S.event(Number(form.dataset.id)) : null
    const multiDay = form.multiDay.checked
    const single = form.dateInput.value ? [form.dateInput.value] : []
    const dates = editing || multiDay ? single : pickedDates(form)
    return {
      department_id: editing
        ? editing.department_id
        : scopeEl.value === 'club'
          ? null
          : Number(scopeEl.value),
      title: form.title.value.trim(),
      dates,
      multiDay,
      endDate: form.endDate.value,
      start: form.start.value,
      end: form.end.value,
      place_normal_id: Number(form.placeNormal.value) || null,
      place_rain_id: Number(form.placeRain.value) || null,
      attendance_required: form.attendance.checked,
      daysBefore: Number(form.daysBefore.value),
      deadlineTime: form.deadlineTime.value || '21:00',
    }
  }

  /** 予定の日の範囲（日付ごと）に重なる施設の状況 */
  function statusesForDates(placeId, f) {
    const days = f.dates.map((d) => ({ d, end: f.multiDay ? f.endDate || d : d }))
    const hits = []
    for (const { d, end } of days) {
      for (const s of S.statusesForEvent(placeId, `${d}T00:00:00`, `${end}T00:00:00`))
        hits.push({ d, s })
    }
    return hits
  }

  /** 入力に合わせて、日付の札・場所の候補・警告・表示を直す */
  function refreshForm(form) {
    const f = readForm(form)
    const editing = !!form.dataset.id
    form.querySelector('.end-date-field').style.display = f.multiDay ? '' : 'none'
    const addBtn = form.querySelector('.add-date')
    if (addBtn) addBtn.style.display = f.multiDay ? 'none' : ''
    const hint = form.querySelector('.multi-hint')
    if (hint) hint.style.display = f.multiDay ? 'none' : ''
    form.querySelector('.deadline-row').style.display = f.attendance_required ? '' : 'none'
    const chips = form.querySelector('[data-chips]')
    // 2 日以上のときだけ、登録する日を全部並べる（1 日なら日付の欄を見れば分かる）
    const listDates = editing || f.multiDay || f.dates.length < 2 ? [] : f.dates
    chips.innerHTML = listDates
      .map(
        (d) =>
          `<span class="chip">${dayText(d)}<button type="button" data-action="ev-del-date" data-d="${d}" aria-label="${d} を外す">×</button></span>`,
      )
      .join('')
    if (listDates.length) {
      chips.insertAdjacentHTML(
        'beforeend',
        `<span class="muted small">${listDates.length} 件の予定ができます</span>`,
      )
    }
    for (const name of ['placeNormal', 'placeRain']) {
      const select = form[name]
      const filter = form
        .querySelector(`[data-filter-for="${name}"]`)
        .value.normalize('NFKC')
        .toLowerCase()
      const current = Number(select.value || select.dataset.selected) || null
      const places = S.db()
        .places.filter((p) => !p.retired_at || p.id === current)
        .filter(
          (p) =>
            !filter ||
            `${p.name}${p.alias || ''}`.normalize('NFKC').toLowerCase().includes(filter) ||
            p.id === current,
        )
      const opts = places.map((p) => {
        const hits = statusesForDates(p.id, f)
        const mark = hits.some((h) => h.s.stage === 'UNAVAILABLE')
          ? '【使えない】'
          : hits.length
            ? '【一部使えない】'
            : ''
        return `<option value="${p.id}" ${p.id === current ? 'selected' : ''}>${mark}${esc(p.name)}${p.alias ? `（${esc(p.alias)}）` : ''} ― ${esc(p.address)}</option>`
      })
      select.innerHTML = `<option value="">${name === 'placeRain' ? 'なし' : '選んでください'}</option>${opts.join('')}`
      select.dataset.selected = current || ''
      const warn = form.querySelector(`[data-warn-for="${name}"]`)
      const hits = current ? statusesForDates(current, f) : []
      const ng = hits.filter((h) => h.s.stage === 'UNAVAILABLE')
      const caution = hits.filter((h) => h.s.stage === 'CAUTION')
      const datesText = (list) =>
        [...new Set(list.map((h) => md(`${h.d}T00:00:00`).replace(/\(.\)/, '')))].join('・')
      warn.innerHTML =
        (ng.length
          ? `<div class="status-line ng">${icon('ng')}${f.dates.length > 1 ? `${datesText(ng)} は` : 'この日は'}使えない状況です：${esc(ng[0].s.body)}（登録はできます）</div>`
          : '') +
        (caution.length
          ? `<div class="status-line warn">${icon('warn')}一部使えない：${esc(caution[0].s.body)}</div>`
          : '')
    }
  }

  document.addEventListener('input', (e) => {
    const form = e.target.closest('form[data-live="event"]')
    if (form) refreshForm(form)
  })
  document.addEventListener('change', (e) => {
    const form = e.target.closest('form[data-live="event"]')
    if (form) refreshForm(form)
  })
  App.action('ev-add-date', (el) => {
    const form = el.closest('form')
    const d = form.dateInput.value
    if (!d) return UI.toast('日付を選んでください')
    const list = pickedDates(form)
    if (list.length >= 31) return UI.toast('日付は 31 個までです')
    form.dates.value = list.join(',')
    // 足した日は、まず 1 週間後にする（毎週の練習が多いため）。日付の欄で変えられる
    let next = d
    do next = dateOnly(addDays(new Date(`${next}T00:00:00`), 7))
    while (list.includes(next))
    form.dateInput.value = next
    refreshForm(form)
    UI.toast(`${dayText(next)} を足しました。日付の欄で変えられます`)
  })
  App.action('ev-del-date', (el) => {
    const form = el.closest('form')
    const rest = pickedDates(form).filter((d) => d !== el.dataset.d)
    // 日付の欄の日を外したら、残りのいちばん後の日を欄に入れる（欄の日は必ず登録する日に入るため）
    if (!rest.includes(form.dateInput.value)) form.dateInput.value = rest[rest.length - 1] || ''
    form.dates.value = rest.filter((d) => d !== form.dateInput.value).join(',')
    refreshForm(form)
  })

  App.action('submit:event', (form) => {
    const u = S.currentUser()
    const editing = form.dataset.id ? S.event(Number(form.dataset.id)) : null
    const f = readForm(form)
    const err = S.validateEvent(f, u, editing)
    form.querySelectorAll('.field-error').forEach((x) => (x.textContent = err[x.dataset.for] || ''))
    if (Object.keys(err).length) {
      UI.toast('入力を確かめてください')
      form.querySelector('.field-error:not(:empty)')?.scrollIntoView({ block: 'center' })
      return
    }
    const unavailable = f.place_normal_id
      ? statusesForDates(f.place_normal_id, f).filter((h) => h.s.stage === 'UNAVAILABLE')
      : []
    const warnHtml = unavailable.length
      ? `<div class="status-line ng">${icon('ng')}使えない状況の日があります：${esc(unavailable[0].s.body)}</div>`
      : ''
    const people = `${S.audienceLabel(f.department_id)}（${S.recipientIds(f.department_id, u.id).length} 人）`
    if (!editing) {
      const when = f.multiDay
        ? `${dayText(f.dates[0])} ${f.start}〜${dayText(f.endDate)} ${f.end}`
        : `${f.dates.map(dayText).join('・')} ${f.start}〜${f.end}`
      UI.dialog({
        title: '予定を登録する',
        body: `<p>${f.dates.length} 件の予定を登録し、${esc(people)}に知らせます。</p><p><b>${esc(when)}</b><br>${esc(f.title)}</p>${f.dates.length > 1 ? `<p class="muted small">通知は 1 人 1 通にまとめます（「${esc(dayText(f.dates[0]))} ${esc(f.title)} ほか ${f.dates.length - 1} 件」）</p>` : ''}${warnHtml}`,
        ok: '登録して知らせる',
        onOk: () => {
          const created = S.createEvents(f, u)
          UI.closeModal()
          UI.toast(`${created.length} 件の予定を登録しました`)
          App.go(
            created.length === 1
              ? `#/events/${created[0].id}`
              : `#/calendar?d=${dateOnly(created[0].starts_at)}`,
          )
        },
      })
      return
    }
    const d = S.diffEvent(editing, f)
    if (!d.anyChanged) return UI.toast('変わったところはありません')
    if (editing.canceled_at) {
      S.updateEvent(editing, f, u, false)
      UI.closeModal()
      UI.toast('保存しました（中止の予定なので知らせていません）')
      return App.go(`#/events/${editing.id}`)
    }
    const forced = d.timeChanged
    UI.dialog({
      title: '変更を保存する',
      body: `
        <label class="check"><input type="checkbox" name="notify" ${forced || d.placeChanged ? 'checked' : ''} ${forced ? 'disabled' : ''}> 変更を${esc(people)}に知らせる</label>
        ${forced ? '<p class="muted small">日時を変えたときは、必ず知らせます</p>' : ''}
        ${d.resetCount ? `<p class="status-line warn">日付が変わるので、出欠の回答 ${d.resetCount} 件が未回答に戻ります</p>` : ''}
        ${warnHtml}
        ${commentField}`,
      ok: '保存',
      onOk: (dlg) => {
        const notify = forced || dlg.notify.checked
        const ann = S.updateEvent(editing, f, u, notify, dlg.comment.value.trim())
        UI.closeModal()
        UI.toast(ann ? '保存して、変更の連絡を送りました' : '保存しました')
        App.go(`#/events/${editing.id}`)
      },
    })
  })

  // ---- SCR-13 を、今の画面の上にモーダルで開く ----
  /** opts：{ id }（編集）か { d, dept }（登録。カレンダーで選んだ日と、範囲で選んでいる部門） */
  function openEventForm(opts) {
    const ctx = {
      user: S.currentUser(),
      params: opts.id ? { id: opts.id } : {},
      query: { d: opts.d || '', dept: opts.dept || '' },
      now: new Date(),
    }
    const html = opts.id || S.creatableScopes(ctx.user).length ? formScreen(ctx) : null
    if (!html) return UI.toast('この予定は変えられません')
    UI.modal({
      title: opts.id ? '予定を直す' : '予定を登録する',
      body: html,
      after: (el) => refreshForm(el.querySelector('form[data-live="event"]')),
    })
  }
  App.action('ev-new', (el) => openEventForm({ d: el.dataset.d, dept: el.dataset.dept }))
  App.action('ev-edit', (el) => openEventForm({ id: el.dataset.id }))

  App.route('/events/:id', { title: '予定の詳細', back: true, render: detail })
})(window)
