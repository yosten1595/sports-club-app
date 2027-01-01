/*
 * SCR-20 連絡の一覧（/announcements）・SCR-21 連絡の詳細（/announcements/:id）・
 * SCR-22 連絡の作成・編集（一覧の「＋ 連絡」・詳細の「編集」から、モーダルで開く）と、
 * 予定の参加者への連絡（SCR-12 の「参加者に連絡する」から、モーダルで開く）
 * 決まり：announcement.md 5 章、画面設計書 SCR-20〜22・SCR-12
 */
;(function (root) {
  'use strict'

  const { esc, icon, mdhm } = root.U
  const S = root.Store
  const UI = root.UI
  const App = root.App

  const section = (title, body, cls = '') =>
    `<section class="section ${cls}"><h2 class="section-title">${esc(title)}</h2>${body}</section>`
  const deptName = (deptId) =>
    deptId == null ? 'クラブ全体（会員全員）' : S.department(deptId).name
  /** 「サッカー部門の 25 人」「会員全員の 98 人」 */
  const audienceText = (deptId, n) =>
    `${deptId == null ? '会員全員' : S.department(deptId).name}の ${n} 人`

  // ---- SCR-20 連絡の一覧 ----
  /** 閉鎖した部門の記録：新しい順に出すだけ（送る・絞り込み・既読の数は出さない。UC-ANN-06） */
  function recordList(ctx) {
    const items = S.listAnnouncements(ctx.user, ctx.scope, '')
    return (
      UI.recordHead(ctx.record, 'announcements') +
      (items.map((a) => UI.announcementCard(ctx, a)).join('') ||
        '<div class="empty-line">連絡はありません</div>')
    )
  }

  function list(ctx) {
    if (ctx.record) return recordList(ctx)
    const u = ctx.user
    const sendable = S.sendableScopes(u).length > 0
    const f = ctx.query.f === 'unread' ? 'unread' : ctx.query.f === 'mine' && sendable ? 'mine' : ''
    const link = (patch) => {
      const x = new URLSearchParams(ctx.query)
      Object.entries(patch).forEach(([k, v]) => (v ? x.set(k, v) : x.delete(k)))
      const qs = x.toString()
      return `#/announcements${qs ? `?${qs}` : ''}`
    }
    const parts = []
    if (sendable) {
      // 範囲で部門を選んでいれば、その部門を宛先の最初の値にする
      const dept = /^\d+$/.test(ctx.scope) ? ctx.scope : ''
      parts.push(
        `<div class="btn-row"><button class="btn-main btn-inline" data-action="ann-new" data-dept="${dept}">＋ 連絡</button></div>`,
      )
    }
    parts.push(`<div class="chip-filter" role="tablist">
      <a role="tab" class="${!f ? 'on' : ''}" href="${link({ f: '' })}">すべて</a>
      <a role="tab" class="${f === 'unread' ? 'on' : ''}" href="${link({ f: 'unread' })}">未読だけ</a>
      ${sendable ? `<a role="tab" class="${f === 'mine' ? 'on' : ''}" href="${link({ f: 'mine' })}">自分が送った</a>` : ''}
    </div>`)
    // 読んでいない緊急連絡は、範囲に関係なく一番上にまとめる
    const urgent = f === 'mine' ? [] : S.urgentUnread(u)
    if (urgent.length)
      parts.push(
        section(
          '緊急の連絡',
          urgent.map((a) => UI.announcementCard(ctx, a)).join(''),
          'urgent-section',
        ),
      )
    const items = S.listAnnouncements(u, ctx.scope, f)
    const empty =
      f === 'unread'
        ? '未読の連絡はありません'
        : f === 'mine'
          ? '自分が送った連絡はありません'
          : '連絡はありません'
    parts.push(
      items.length
        ? items
            .map((a) =>
              UI.announcementCard(ctx, a, { stats: f === 'mine' || S.canSeeReadStatus(u, a) }),
            )
            .join('')
        : urgent.length
          ? ''
          : `<div class="empty-line">${empty}</div>`,
    )
    return parts.join('')
  }

  // ---- SCR-21 連絡の詳細 ----
  function detail(ctx) {
    const u = ctx.user
    const a = S.announcement(Number(ctx.params.id))
    // 見られない連絡は 404（ほかの部門にどんな連絡があるかを知らせない）
    if (!a || !S.canSeeAnnouncement(u, a)) return null
    S.markRead(u, a) // 開いたら既読（宛先でなければ何もしない）
    const parts = []
    const action = a.event_action ? S.ACTION_LABELS[a.event_action] : ''
    const imgs = S.images(a)
    const canDelete = S.isOffice(u) && S.canDeleteImage(u, a)

    parts.push(UI.closedBanner(a.department_id))
    parts.push(`
      <div class="detail-head ann-head ${a.is_urgent ? 'urgent' : ''}">
        <div class="card-top">
          ${a.is_urgent ? '<span class="badge badge-urgent">緊急</span>' : ''}
          ${UI.scopeBadge(a.department_id)}
          ${action ? `<span class="badge badge-action">${esc(action)}</span>` : ''}
          ${S.canEdit(u, a) ? `<button class="btn-sub btn-small push-right" data-action="ann-edit" data-id="${a.id}">編集</button>` : ''}
        </div>
        <h2 class="detail-title">${esc(a.title)}</h2>
        <div class="muted">${esc(S.senderLabel(a))}・${esc(mdhm(a.created_at))}</div>
        ${a.edited_at ? `<div class="edited">${esc(mdhm(a.edited_at))} に直しました</div>` : ''}
      </div>`)

    // 予定の変更の連絡・参加者への連絡：予定の日時と今の場所、「予定を見る」
    const ev = a.event_id ? S.event(a.event_id) : null
    if (ev && S.canSeeEvent(u, ev)) {
      const p = S.currentPlace(ev)
      parts.push(`
        <a class="card card-link ann-event" href="#/events/${ev.id}">
          <div class="card-top">${UI.scopeBadge(ev.department_id)}${ev.canceled_at ? '<span class="badge badge-canceled">中止</span>' : ''}<b>${esc(ev.title)}</b></div>
          <div class="when">${esc(S.eventWhen(ev))}</div>
          ${ev.canceled_at ? '' : `<div class="place ${ev.place_mode === 'RAIN' ? 'rain' : ''}">${ev.place_mode === 'RAIN' ? `${icon('umbrella')}雨天時の場所` : '今の場所'}：${esc(p ? p.name : '')}</div>`}
          <div class="more-link">予定を見る →</div>
        </a>`)
    }

    parts.push(`<div class="ann-body">${esc(a.body)}</div>`)
    if (imgs.length) {
      parts.push(
        `<div class="photos ann-photos">${imgs
          .map(
            (i) =>
              `<div class="photo-wrap">${UI.photoButton(i.label, i.id)}${canDelete ? `<button type="button" class="photo-menu" data-action="ann-photo-menu" data-id="${a.id}" data-img="${i.id}" aria-label="写真「${esc(i.label)}」のメニュー">⋯</button>` : ''}</div>`,
          )
          .join('')}</div><div class="muted small">写真を押すと拡大します</div>`,
      )
    }

    if (S.canSeeReadStatus(u, a)) parts.push(readStatusSection(ctx, a))
    else if (S.canReadRecords(u, a.department_id))
      parts.push(
        `<div class="muted small section">${
          S.isClosingNotice(a)
            ? '閉鎖の連絡は、宛先の人が開けないため既読を数えません'
            : '部門の閉鎖で宛先の人が開けなくなったため、既読の状況は出しません'
        }</div>`,
      )
    return parts.join('')
  }

  /** 既読の状況（UC-ANN-03）：既読の数・読んだ人／読んでいない人・保護者の印・再通知 */
  function readStatusSection(ctx, a) {
    const st = S.readStatus(a)
    const tab = ctx.query.rs === 'read' ? 'read' : 'unread'
    const href = (t) => `#/announcements/${a.id}${t === 'read' ? '?rs=read' : ''}`
    const rows = (tab === 'read' ? st.read : st.unread)
      .map((x) => {
        const guardianNote = x.guardiansRead.length
          ? `<div class="guardian-read">保護者（${esc(x.guardiansRead.map((g) => `${g.name}さん`).join('・'))}）は読みました</div>`
          : ''
        return `<li><b>${esc(x.user.name)}</b><span class="muted">${esc(x.role)}</span>${x.read_at ? `<span class="muted">${esc(mdhm(x.read_at))}</span>` : ''}${guardianNote}</li>`
      })
      .join('')
    const none = tab === 'read' ? 'まだだれも読んでいません' : '読んでいない人はいません'
    const btn = st.targets.length
      ? `<button class="btn-wide" data-action="ann-renotify" data-id="${a.id}" data-count="${a.renotify_count}">読んでいない人に再通知する</button>`
      : `<button class="btn-wide" disabled>読んでいない人に再通知する</button><div class="muted small">${st.unread.length ? '読んでいない人は、保護者が読んだ子だけです' : '読んでいない人はいません'}</div>`
    return section(
      '既読の状況',
      `<div class="att-counts big">既読 ${st.read.length} / ${st.total}</div>
      <div class="segmented small-seg" role="tablist">
        <a role="tab" class="${tab === 'read' ? 'on' : ''}" href="${href('read')}">読んだ人 (${st.read.length})</a>
        <a role="tab" class="${tab === 'unread' ? 'on' : ''}" href="${href('unread')}">読んでいない人 (${st.unread.length})</a>
      </div>
      ${tab === 'unread' && st.guardianCovered ? `<div class="muted small">（うち保護者が読んだ子 ${st.guardianCovered} 人）</div>` : ''}
      <ul class="att-list rs-list">${rows || `<li class="muted">${none}</li>`}</ul>
      ${st.gone ? `<div class="muted small">見られなくなった人 ${st.gone} 人（数に入れていません）</div>` : ''}
      ${btn}
      ${a.renotify_count ? `<div class="muted small">再通知 ${a.renotify_count} 回（最後は ${esc(mdhm(a.last_renotified_at))}）</div>` : ''}`,
      'read-status',
    )
  }

  App.action('ann-renotify', (el) => {
    const u = S.currentUser()
    const a = S.announcement(Number(el.dataset.id))
    if (!a || !S.canSeeReadStatus(u, a)) return
    const st = S.readStatus(a)
    const seen = Number(el.dataset.count)
    UI.dialog({
      title: '再通知する',
      body: `<p>${st.targets.length} 人に通知を送ります${st.guardianCovered ? `（保護者が読んだ ${st.guardianCovered} 人には送りません）` : ''}。</p>
        <p class="muted small">通知の題名は「【再通知】${esc(a.title)}」です。${a.is_urgent ? '緊急連絡なので、通知を止めている人にも届きます。' : ''}</p>`,
      ok: '送る',
      onOk: () => {
        const res = S.renotify(a, u, seen)
        if (res.error === 'CONFLICT') UI.toast('ほかの人が先に再通知しました。読み込み直しました')
        else if (res.error === 'NO_UNREAD') UI.toast('読んでいない人はいません')
        else if (!res.error) UI.toast(`${res.sent} 人に再通知しました（${res.count} 回目）`)
        App.render()
      },
    })
  })

  App.action('ann-photo-menu', (el) => {
    const u = S.currentUser()
    const a = S.announcement(Number(el.dataset.id))
    if (!a || !S.canDeleteImage(u, a)) return
    const sender = S.user(a.sender_id)
    UI.dialog({
      title: 'この写真を消す',
      body: `<p>この写真を消します。送った人（${esc(sender ? sender.name : '')}）と宛先の人に見えなくなります。</p><p class="muted small">消した写真は元に戻せません。</p>`,
      ok: 'この写真を消す',
      danger: true,
      onOk: () => {
        S.deleteImage(a, Number(el.dataset.img), u)
        UI.toast('写真を消しました')
        App.render()
      },
    })
  })

  App.action('photo-zoom', (el) => {
    UI.dialog({
      title: `写真：${el.dataset.label}`,
      body: `<div class="zoom">${UI.photoThumb(el.dataset.label, Number(el.dataset.seed))}</div>`,
      ok: '閉じる',
      cancel: false,
    })
  })

  // ---- SCR-22 連絡の作成・編集（今の画面の上にモーダルで開く） ----
  const actions = (label) =>
    `<div class="form-actions"><button type="button" class="btn-sub" data-modal="close">キャンセル</button><button class="btn-main" type="submit">${esc(label)}</button></div>`
  const photoNote = (verb) =>
    `<div class="field"><span class="field-label">写真（4 枚まで）</span><div class="muted small">写真を${verb}操作は、プロトタイプでは省略しています</div></div>`

  /** 「＋ 連絡」：宛先の最初の値は、範囲で選んでいる部門（なければ自分の最初の部門） */
  function openNew(deptQuery) {
    const u = S.currentUser()
    const scopes = S.sendableScopes(u)
    if (!scopes.length) return UI.toast('連絡を送れるのは、指導者と事務局です')
    const pick = deptQuery === 'club' ? null : Number(deptQuery)
    const dept = scopes.includes(pick) ? pick : (scopes.find((s) => s != null) ?? scopes[0])
    UI.modal({
      title: '連絡を送る',
      body: `
        <form class="form ann-form" data-form="ann" data-live="ann" novalidate>
          <label class="field">宛先
            <select name="scope">${scopes.map((s) => `<option value="${s == null ? 'club' : s}" ${s === dept ? 'selected' : ''}>${esc(deptName(s))}</option>`).join('')}</select>
            <span class="muted small" data-count></span>
            <span class="field-error" data-for="scope"></span>
          </label>
          ${fields({ title: '', body: '', urgent: false })}
          ${photoNote('選ぶ')}
          ${actions('送信')}
        </form>`,
      after: (el) => refreshCount(el.querySelector('form')),
    })
  }
  App.action('ann-new', (el) => openNew(el.dataset.dept))

  /** 緊急・題名・本文の欄 */
  function fields(v) {
    return `
      <div class="field">
        <label class="check"><input type="checkbox" name="urgent" ${v.urgent ? 'checked' : ''}> 緊急（通知の設定に関係なく届きます）</label>
      </div>
      <label class="field">題名（100 文字まで）<input name="title" value="${esc(v.title)}"><span class="field-error" data-for="title"></span></label>
      <label class="field">本文（2000 文字まで）<textarea name="body" rows="7">${esc(v.body)}</textarea><span class="field-error" data-for="body"></span></label>`
  }

  function readFields(form) {
    return {
      title: form.title ? form.title.value.trim() : '',
      body: form.body ? form.body.value.trim() : '',
      is_urgent: form.urgent ? form.urgent.checked : false,
    }
  }
  function showErrors(form, err) {
    form.querySelectorAll('.field-error').forEach((x) => (x.textContent = err[x.dataset.for] || ''))
    if (Object.keys(err).length) {
      UI.toast('入力を確かめてください')
      form.querySelector('.field-error:not(:empty)')?.scrollIntoView({ block: 'center' })
      return true
    }
    return false
  }
  const scopeValue = (form) => (form.scope.value === 'club' ? null : Number(form.scope.value))

  /** 宛先を選ぶと、届く人数を出す */
  function refreshCount(form) {
    const u = S.currentUser()
    const deptId = scopeValue(form)
    form.querySelector('[data-count]').textContent =
      `${audienceText(deptId, S.recipientIds(deptId, u.id).length)}に届きます（自分は入りません）`
  }
  document.addEventListener('change', (e) => {
    const form = e.target.closest('form[data-live="ann"]')
    if (form) refreshCount(form)
  })

  App.action('submit:ann', (form) => {
    const u = S.currentUser()
    const f = { ...readFields(form), department_id: scopeValue(form) }
    if (showErrors(form, S.validateAnnouncement(f))) return
    if (!S.canSendTo(u, f.department_id)) return UI.toast('この宛先には送れません')
    const n = S.recipientIds(f.department_id, u.id).length
    UI.dialog({
      title: f.is_urgent ? '緊急連絡を送る' : '連絡を送る',
      body: `<p>${n ? `${esc(audienceText(f.department_id, n))}に送ります。` : '宛先の人がいません（連絡の一覧には残ります）。'}</p>
        ${f.is_urgent ? '<p class="status-line ng">緊急連絡は、通知を止めている人にも届きます</p>' : ''}`,
      ok: '送る',
      danger: f.is_urgent,
      onOk: () => {
        const a = S.sendAnnouncement(f, u)
        UI.closeModal()
        UI.toast(f.is_urgent ? '緊急連絡を送りました' : '連絡を送りました')
        App.go(`#/announcements/${a.id}`)
      },
    })
  })

  // ---- 編集（送った人だけ。宛先と緊急は変えられない） ----
  App.action('ann-edit', (el) => {
    const u = S.currentUser()
    const a = S.announcement(Number(el.dataset.id))
    if (!a || !S.canSeeAnnouncement(u, a) || !S.canEdit(u, a))
      return UI.toast('この連絡は直せません')
    const eventChange = S.isEventChange(a)
    const imgs = S.images(a)
    UI.modal({
      title: '連絡を直す',
      body: `
        <form class="form ann-form" data-form="ann-edit" data-id="${a.id}" novalidate>
          <div class="field"><span class="field-label">宛先</span><div class="fixed">${UI.scopeBadge(a.department_id)} ${a.event_action ? `<span class="badge badge-action">${esc(S.ACTION_LABELS[a.event_action])}</span>` : ''}<span class="muted">（送ったあとは変えられません）</span></div></div>
          <div class="field"><span class="field-label">緊急</span><div class="fixed">${a.is_urgent ? '緊急' : '緊急ではない'} <span class="muted">（変えられません）</span></div></div>
          ${
            eventChange
              ? `<div class="notice">予定の変更の連絡は、自動で作った文なので、題名・本文を直せません。写真だけを直せます。</div>
                 <div class="field"><span class="field-label">題名</span><div class="fixed">${esc(a.title)}</div></div>
                 <div class="field"><span class="field-label">本文</span><div class="fixed ann-body">${esc(a.body)}</div></div>`
              : `<label class="field">題名（100 文字まで）<input name="title" value="${esc(a.title)}"><span class="field-error" data-for="title"></span></label>
                 <label class="field">本文（2000 文字まで）<textarea name="body" rows="7">${esc(a.body)}</textarea><span class="field-error" data-for="body"></span></label>`
          }
          <div class="field"><span class="field-label">写真（${imgs.length} / 4 枚）</span>
            ${imgs.length ? `<div class="photos">${imgs.map((i) => `<label class="photo-del">${UI.photoThumb(i.label, i.id)}<span><input type="checkbox" name="del" value="${i.id}"> ✕ 消す</span></label>`).join('')}</div>` : '<div class="muted small">写真はありません</div>'}
            <div class="muted small">写真を足す操作は、プロトタイプでは省略しています</div>
          </div>
          <div class="muted small">保存しても、通知は送り直しません。</div>
          ${actions('保存')}
        </form>`,
    })
  })

  App.action('submit:ann-edit', (form) => {
    const u = S.currentUser()
    const a = S.announcement(Number(form.dataset.id))
    if (!a || !S.canEdit(u, a)) return UI.toast('この連絡は直せません')
    const eventChange = S.isEventChange(a)
    const f = eventChange ? { title: a.title, body: a.body } : readFields(form)
    if (showErrors(form, S.validateAnnouncement(f, { editing: true, eventChange }))) return
    f.deleteImageIds = [...form.querySelectorAll('[name=del]:checked')].map((x) => Number(x.value))
    const changed = S.editAnnouncement(a, f, u)
    if (!changed) return UI.toast('変わったところはありません')
    UI.closeModal()
    App.render()
    UI.dialog({
      title: '直しました',
      body: '<p>通知は送り直していません。読んだ人にも知らせるには、新しい連絡を送ってください。読んでいない人には再通知できます。</p>',
      ok: 'わかりました',
      cancel: false,
    })
  })

  // ---- 予定の参加者への連絡（announcement.md 5.13。SCR-12 の「参加者に連絡する」から開く） ----
  function openParticipants(eventId) {
    const u = S.currentUser()
    const ev = S.event(eventId)
    if (!ev || !S.canSeeEvent(u, ev) || !S.canContactParticipants(u, ev))
      return UI.toast('この予定には、もう参加者への連絡を送れません')
    const who = ev.attendance_required
      ? `この予定の<b>出席と未回答の${ev.department_id == null ? '人' : '子'}と、その保護者</b>に届きます。欠席と答えた${ev.department_id == null ? '人' : '子'}の家族には届きません。`
      : `出欠を取らない予定なので、${esc(S.audienceLabel(ev.department_id))}に届きます。`
    UI.modal({
      title: '参加者に連絡する',
      body: `
        <form class="form ann-form" data-form="ann-participants" data-event="${ev.id}" novalidate>
          <div class="field"><span class="field-label">予定</span>
            <div class="fixed">${UI.scopeBadge(ev.department_id)} <b>${esc(ev.title)}</b> ${esc(S.eventWhen(ev))}</div>
          </div>
          <div class="notice">${who}送る前に、宛先の一覧を確かめます。</div>
          ${fields({ title: S.participantTitle(ev), body: '', urgent: false })}
          ${photoNote('選ぶ')}
          ${actions('宛先を確かめる')}
        </form>`,
    })
  }
  App.action('ann-participants', (el) => openParticipants(Number(el.dataset.event)))

  function previewBody(ev, p, message) {
    const club = ev.department_id == null
    const labels = club ? { PRESENT: '参加', NONE: '未回答' } : { PRESENT: '出席', NONE: '未回答' }
    const summary = ev.attendance_required
      ? `${p.peopleCount} 人の${club ? '人' : '子'}と、その保護者 ${p.guardianCount} 人（合わせて ${p.ids.length} 人）に送ります`
      : `${esc(S.audienceLabel(ev.department_id))}の ${p.ids.length} 人に送ります`
    const rows = p.rows
      .map(
        (r) =>
          `<li><b>${esc(r.user.name)}</b>${r.status ? `<span class="badge ${r.status === 'PRESENT' ? 'badge-present' : 'badge-none'}">${labels[r.status]}</span>` : ''}${r.guardians.length ? `<span class="muted">保護者：${esc(r.guardians.map((g) => g.name).join('・'))}</span>` : ''}</li>`,
      )
      .join('')
    return `
      ${message ? `<p class="status-line warn" role="alert">${esc(message)}</p>` : ''}
      <p><b>${summary}</b></p>
      <ul class="att-list preview-list">${rows || '<li class="muted">宛先の人がいません</li>'}</ul>
      <p class="muted small">電話番号・メールアドレスは出しません。「キャンセル」で入力に戻ります（入れたものは残ります）。</p>
      ${ev.attendance_required ? `<button type="button" class="link demo-link" data-action="ann-demo-change" data-event="${ev.id}">（デモ）ほかの人が出欠を答え直したことにする</button>` : ''}`
  }

  /** 宛先の一覧は、入力のモーダルの上に確認ダイアログで重ねて出す */
  function showPreview(form, ev, p, message) {
    const u = S.currentUser()
    UI.dialog({
      title: '宛先の一覧',
      body: previewBody(ev, p, message),
      ok: '送信する',
      cancel: 'キャンセル',
      onOk: () => {
        const f = readFields(form)
        const res = S.sendParticipants(ev, f, u, p.version)
        if (res.error === 'RECIPIENTS_CHANGED') {
          showPreview(form, ev, res.preview, '宛先が変わりました。もう一度確かめてください')
          return false
        }
        UI.closeModal()
        if (res.error) {
          UI.toast('この予定には、もう参加者への連絡を送れません')
          return App.go(`#/events/${ev.id}`)
        }
        UI.toast('参加者に連絡を送りました')
        App.go(`#/announcements/${res.announcement.id}`)
      },
    })
  }

  App.action('submit:ann-participants', (form) => {
    const u = S.currentUser()
    const ev = S.event(Number(form.dataset.event))
    if (!ev || !S.canContactParticipants(u, ev)) return UI.toast('この予定には送れません')
    if (showErrors(form, S.validateAnnouncement(readFields(form), { participants: true }))) return
    showPreview(form, ev, S.participantPreview(ev, u))
  })

  /** デモ用：一覧を出したあとに、だれかが出欠を答え直したことにする（本番にはないもの） */
  App.action('ann-demo-change', (el) => {
    const ev = S.event(Number(el.dataset.event))
    const p = S.participantPreview(ev, S.currentUser())
    const row = p.rows.find((r) => r.status === 'PRESENT') || p.rows[0]
    if (!row) return
    S.answer(ev, row.user.id, 'ABSENT', row.guardians[0] || row.user)
    UI.toast(
      `（デモ）${row.user.name}さんの出欠が「欠席」に変わりました。このまま「送信する」を押してください`,
    )
  })

  App.route('/announcements', { title: '連絡', scope: true, records: true, render: list })
  App.route('/announcements/:id', { title: '連絡', back: true, render: detail })
})(window)
