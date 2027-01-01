/*
 * SCR-16 施設の一覧（/places）・SCR-17 施設の詳細（/places/:id）・SCR-59 施設の登録・編集（一覧・詳細からモーダルで開く）
 * 見られるのは事務局と指導者だけ（保護者・生徒・会員には 404）。使用停止の施設は事務局だけ。
 * 決まり：facility.md 5 章、画面設計書 SCR-16・17・59
 */
;(function (root) {
  'use strict'

  const { esc, icon, md, mdhm } = root.U
  const { dateOnly } = root.MockData
  const S = root.Store
  const UI = root.UI
  const App = root.App

  const staff = (u) => S.isOffice(u) || S.hasRole(u, 'COACH')
  const mapUrl = (address) =>
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
  const dayText = (d) => (d ? md(`${d}T00:00:00`) : '')
  const period = (s) =>
    s.starts_on || s.ends_on ? `（${dayText(s.starts_on)}〜${dayText(s.ends_on)}）` : ''
  /** 名前の横の（サッカー）など：入れた人・書いた人の部門。事務局は「事務局」 */
  function personTag(id) {
    const p = S.user(id)
    if (!p) return ''
    if (S.isOffice(p)) return `${p.family_name}（事務局）`
    const dept = [...S.deptRoles(p)].find(([, r]) => r.has('COACH'))
    return `${p.family_name}${dept ? `（${S.department(dept[0]).short}）` : ''}`
  }

  // ---- SCR-16 施設の一覧 ----
  function list(ctx) {
    const u = ctx.user
    const office = S.isOffice(u)
    const tab = office && ctx.query.tab === 'retired' ? 'retired' : 'active'
    const stage = ['UNAVAILABLE', 'CAUTION'].includes(ctx.query.stage) ? ctx.query.stage : ''
    const q = new URLSearchParams(ctx.query)
    const link = (patch) => {
      const x = new URLSearchParams(q)
      Object.entries(patch).forEach(([k, v]) => (v ? x.set(k, v) : x.delete(k)))
      return `#/places?${x.toString()}`
    }
    const places = S.db()
      .places.filter((p) => (tab === 'retired' ? p.retired_at : !p.retired_at))
      .sort((a, b) => (a.name < b.name ? -1 : 1))
      .map((p) => ({ p, st: S.placeState(p.id, ctx.now) }))
      .filter(
        ({ st }) =>
          !stage ||
          st.stage === stage ||
          (stage === 'CAUTION' && st.current.some((s) => s.stage === 'CAUTION')),
      )
    const rows = places
      .map(({ p, st }) => {
        const top = st.top
        const others = st.current.length - 1
        const upcoming = st.upcoming[0]
        return `
        <a class="card card-link place-row" href="#/places/${p.id}" data-name="${esc(`${p.name}${p.alias || ''}`)}">
          <div class="place-row-name">${st.stage ? `<span class="status-mark ${st.stage === 'UNAVAILABLE' ? 'ng' : 'warn'}">${st.stage === 'UNAVAILABLE' ? icon('ng') : icon('warn')}</span>` : ''}<b>${esc(p.name)}</b></div>
          ${p.alias ? `<div class="muted small">呼び名：${esc(p.alias)}</div>` : ''}
          ${top ? `<div class="status-line ${st.stage === 'UNAVAILABLE' ? 'ng' : 'warn'}">${st.stage === 'UNAVAILABLE' ? '使えない' : '一部使えない'}：${esc(top.body)}${others > 0 ? ` ほか ${others} 件` : ''}</div>` : `<div class="muted small">住所：${esc(p.address)}</div>`}
          ${upcoming ? `<div class="muted small">予定あり ${dayText(upcoming.starts_on)}〜${dayText(upcoming.ends_on)} ${esc(upcoming.body)}</div>` : ''}
          ${office ? `<div class="muted small right">これからの予定 ${S.futureEventsUsing(p.id).length} 件</div>` : ''}
        </a>`
      })
      .join('')
    return `
      ${office ? '<div class="btn-row"><button class="btn-main btn-inline" data-action="pl-new">＋ 施設を登録</button></div>' : ''}
      ${
        office
          ? `<div class="segmented small-seg"><a class="${tab === 'active' ? 'on' : ''}" href="${link({ tab: '' })}">使用中</a><a class="${tab === 'retired' ? 'on' : ''}" href="${link({ tab: 'retired' })}">使用停止</a></div>`
          : ''
      }
      <input type="search" class="place-list-filter" data-live="places" placeholder="施設名で絞り込む" aria-label="施設名で絞り込む">
      <div class="chip-filter">
        <a class="${!stage ? 'on' : ''}" href="${link({ stage: '' })}">すべて</a>
        <a class="${stage === 'UNAVAILABLE' ? 'on' : ''}" href="${link({ stage: 'UNAVAILABLE' })}">使えない</a>
        <a class="${stage === 'CAUTION' ? 'on' : ''}" href="${link({ stage: 'CAUTION' })}">一部</a>
      </div>
      ${rows || '<div class="empty-line">施設はありません</div>'}`
  }
  document.addEventListener('input', (e) => {
    if (!e.target.matches('[data-live="places"]')) return
    const q = e.target.value.trim().normalize('NFKC').toLowerCase()
    document.querySelectorAll('.place-row').forEach((row) => {
      row.style.display =
        !q || row.dataset.name.normalize('NFKC').toLowerCase().includes(q) ? '' : 'none'
    })
  })

  // ---- SCR-17 施設の詳細 ----
  function detail(ctx) {
    const u = ctx.user
    const p = S.place(Number(ctx.params.id))
    if (!p || (p.retired_at && !S.isOffice(u))) return null
    const office = S.isOffice(u)
    const st = S.placeState(p.id, ctx.now)
    const photos = S.db().place_images.filter((i) => i.place_id === p.id)
    const resolved = S.db()
      .place_statuses.filter((s) => s.place_id === p.id && s.resolved_at)
      .sort((a, b) => new Date(b.resolved_at) - new Date(a.resolved_at))
    const notes = S.db()
      .place_notes.filter((n) => n.place_id === p.id && !n.deleted_at)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    const retired = !!p.retired_at

    const statusItem = (s, kind) => `
      <div class="status-item ${s.stage === 'UNAVAILABLE' ? 'ng' : 'warn'} ${kind === 'resolved' ? 'resolved' : ''}">
        <div><b>${S.statusLabel(s.stage)}</b>${esc(period(s))}${kind === 'upcoming' ? ' <span class="badge badge-late">予定あり</span>' : ''}</div>
        <div>${esc(s.body)}</div>
        ${kind === 'expired' ? '<div class="status-line warn">期間が過ぎています。直っていれば解決にしてください</div>' : ''}
        <div class="muted small">${esc(personTag(s.created_by))} ${md(s.created_at)}${kind === 'resolved' ? ` ・解決：${esc(personTag(s.resolved_by))} ${md(s.resolved_at)}` : ''}</div>
        ${
          retired
            ? ''
            : `<div class="btn-row">
          ${kind === 'resolved' ? `<button class="btn-sub" data-action="st-reopen" data-id="${s.id}">解決を取り消す</button>` : `<button class="btn-sub" data-action="st-edit" data-id="${s.id}">編集</button><button class="btn-sub" data-action="st-resolve" data-id="${s.id}">解決</button>`}
          <button class="btn-sub" data-action="st-log" data-id="${s.id}">履歴</button>
        </div>`
        }
      </div>`

    return `
      ${retired ? `<div class="banner closed-banner">使用停止中 ${office ? `<button class="btn-sub" data-action="pl-unretire" data-id="${p.id}">使用を再開</button>` : ''}</div>` : ''}
      <div class="detail-head">
        <div class="head-row"><h2 class="detail-title">${esc(p.name)}</h2>${office ? `<button class="btn-sub" data-action="pl-edit" data-id="${p.id}">編集</button>` : ''}</div>
        ${p.alias ? `<div class="muted">呼び名：${esc(p.alias)}</div>` : ''}
        <div>${esc(p.address)} <a href="${mapUrl(p.address)}" target="_blank" rel="noopener">地図で開く</a></div>
        ${p.note ? `<div class="muted small">${esc(p.note)}</div>` : ''}
        ${photos.length ? `<div class="photos">${photos.map((i) => UI.photoButton(i.label, i.id)).join('')}</div>` : ''}
      </div>
      <section class="section">
        <div class="head-row"><h2 class="section-title">状況</h2>${retired ? '' : `<button class="btn-sub" data-action="st-new" data-place="${p.id}">＋ 状況を入れる</button>`}</div>
        ${st.current.map((s) => statusItem(s, 'current')).join('')}
        ${st.upcoming.map((s) => statusItem(s, 'upcoming')).join('')}
        ${st.expired.map((s) => statusItem(s, 'expired')).join('')}
        ${!st.current.length && !st.upcoming.length && !st.expired.length ? '<div class="empty-line">今は問題ありません</div>' : ''}
        ${resolved.length ? `<details><summary>解決した状況（${resolved.length}）</summary>${resolved.map((s) => statusItem(s, 'resolved')).join('')}</details>` : ''}
      </section>
      <section class="section">
        <h2 class="section-title">情報共有</h2>
        <p class="muted small">事務局と指導者だけが見られます。書き込んでも通知はしません。</p>
        ${
          retired
            ? ''
            : `<form class="note-form" data-form="place-note" data-place="${p.id}"><textarea name="body" rows="2" maxlength="1000" placeholder="書き込む…（例：駐車場は 8 時半まで開かない）"></textarea><div class="btn-row"><span class="muted small">写真（プロトタイプでは省略）</span><button class="btn-main btn-inline" type="submit">送信</button></div></form>`
        }
        ${notes
          .map(
            (n) => `
          <div class="note">
            <div class="muted small">${esc(personTag(n.created_by))} ${mdhm(n.created_at)}${n.edited_at ? ' ・編集済み' : ''}</div>
            <div class="note-body">${esc(n.body)}</div>
            <div class="btn-row">
              ${n.created_by === u.id ? `<button class="link" data-action="note-edit" data-id="${n.id}">編集</button>` : ''}
              ${n.created_by === u.id || office ? `<button class="link danger-link" data-action="note-del" data-id="${n.id}">削除</button>` : ''}
            </div>
          </div>`,
          )
          .join('')}
      </section>`
  }

  // 状況の入力ダイアログ
  function statusDialog(placeId, existing) {
    const u = S.currentUser()
    const v = existing || {
      stage: 'UNAVAILABLE',
      body: '',
      starts_on: dateOnly(new Date()),
      ends_on: '',
    }
    UI.dialog({
      title: existing ? '状況を直す' : '状況を入れる',
      body: `
        <div class="radio-row">
          <label><input type="radio" name="stage" value="UNAVAILABLE" ${v.stage === 'UNAVAILABLE' ? 'checked' : ''}> 使えない</label>
          <label><input type="radio" name="stage" value="CAUTION" ${v.stage === 'CAUTION' ? 'checked' : ''}> 一部使えない</label>
        </div>
        <label class="field">内容（500 文字まで）<textarea name="body" rows="3" maxlength="500">${esc(v.body)}</textarea></label>
        <div class="time-row"><label>いつから<input type="date" name="from" value="${v.starts_on || ''}"></label><span>〜</span><label>いつまで<input type="date" name="to" value="${v.ends_on || ''}"></label></div>
        <p class="muted small">どちらも空でかまいません（空なら「今から」「解決するまで」）。写真は 4 枚まで（プロトタイプでは省略）</p>`,
      ok: '保存',
      onOk: (form, fail) => {
        const body = form.body.value.trim()
        if (!body) return fail('内容を 500 文字以内で入力してください') || false
        if (form.from.value && form.to.value && form.to.value < form.from.value)
          return fail('終わりの日は始まりの日より後にしてください') || false
        const notice = S.saveStatus(
          placeId,
          {
            stage: form.stage.value,
            body,
            starts_on: form.from.value || null,
            ends_on: form.to.value || null,
          },
          u,
          existing,
        )
        UI.toast(notice || '保存しました')
        App.render()
      },
    })
  }
  const statusById = (id) => S.db().place_statuses.find((s) => s.id === Number(id))
  App.action('st-new', (el) => statusDialog(Number(el.dataset.place)))
  App.action('st-edit', (el) => {
    const s = statusById(el.dataset.id)
    statusDialog(s.place_id, s)
  })
  App.action('st-resolve', (el) => {
    const s = statusById(el.dataset.id)
    UI.dialog({
      title: '解決にする',
      body: `<p>「${esc(s.body)}」を解決にします。</p>`,
      ok: '解決にする',
      onOk: () => {
        S.resolveStatus(s, S.currentUser())
        UI.toast('解決にしました')
        App.render()
      },
    })
  })
  App.action('st-reopen', (el) => {
    const s = statusById(el.dataset.id)
    const notice = S.reopenStatus(s, S.currentUser())
    UI.toast(notice || '解決を取り消しました')
    App.render()
  })
  App.action('st-log', (el) => {
    const s = statusById(el.dataset.id)
    const names = {
      CREATE: '入れた',
      UPDATE: '直した',
      RESOLVE: '解決にした',
      REOPEN: '解決を取り消した',
    }
    const logs = S.db()
      .place_status_logs.filter((l) => l.status_id === s.id)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    UI.dialog({
      title: '状況の履歴',
      body: `<ul class="log-list">${logs.map((l) => `<li><b>${names[l.action]}</b> ${esc(personTag(l.actor_id))} ${mdhm(l.created_at)}<div class="muted small">${S.statusLabel(l.stage)}：${esc(l.body)}${esc(period(l))}</div></li>`).join('')}</ul>`,
      ok: '閉じる',
      cancel: false,
    })
  })
  App.action('submit:place-note', (form) => {
    const body = form.body.value.trim()
    if (!body) return UI.toast('本文か写真のどちらかを入れてください')
    S.addNote(Number(form.dataset.place), body, S.currentUser())
    UI.toast('書き込みました')
    App.render()
  })
  const noteById = (id) => S.db().place_notes.find((n) => n.id === Number(id))
  App.action('note-edit', (el) => {
    const n = noteById(el.dataset.id)
    UI.dialog({
      title: '書き込みを直す',
      body: `<textarea name="body" rows="4" maxlength="1000">${esc(n.body)}</textarea>`,
      ok: '保存',
      onOk: (form, fail) => {
        if (!form.body.value.trim()) return fail('本文か写真のどちらかを入れてください') || false
        n.body = form.body.value.trim()
        n.edited_at = new Date().toISOString()
        S.save()
        App.render()
      },
    })
  })
  App.action('note-del', (el) => {
    const n = noteById(el.dataset.id)
    UI.dialog({
      title: '書き込みを消す',
      body: '<p>この書き込みを消します。消した書き込みは、だれにも見えなくなります。</p>',
      ok: '消す',
      danger: true,
      onOk: () => {
        n.deleted_at = new Date().toISOString()
        n.deleted_by = S.currentUser().id
        S.save()
        UI.toast('消しました')
        App.render()
      },
    })
  })
  App.action('pl-unretire', (el) => {
    S.place(Number(el.dataset.id)).retired_at = null
    S.save()
    UI.toast('使用を再開しました')
    App.render()
  })

  // ---- SCR-59 施設の登録・編集（事務局） ----
  function form(p) {
    const photos = p ? S.db().place_images.filter((i) => i.place_id === p.id) : []
    const future = p ? S.futureEventsUsing(p.id) : []
    const used = p ? S.anyEventsUsing(p.id) : false
    return `
      <form class="form" data-form="place" data-live="place" data-id="${p ? p.id : ''}" novalidate>
        <label class="field">正式名称（100 文字まで）<input name="name" maxlength="100" value="${esc(p ? p.name : '')}"><span class="field-error" data-for="name"></span></label>
        <div class="similar" data-similar></div>
        <label class="field">よく使われる呼び名（任意）<input name="alias" maxlength="100" value="${esc(p && p.alias ? p.alias : '')}"></label>
        <label class="field">住所（200 文字まで）<input name="address" maxlength="200" value="${esc(p ? p.address : '')}"><span class="field-error" data-for="address"></span></label>
        <label class="field">補足（行き方・入口・駐車場など。任意）<textarea name="note" maxlength="500" rows="3">${esc(p && p.note ? p.note : '')}</textarea></label>
        <div class="field"><span class="field-label">写真（4 枚まで）</span><div class="photos">${photos.map((i) => UI.photoThumb(i.label, i.id)).join('')}</div><div class="muted small">写真を選ぶ操作は、プロトタイプでは省略しています</div></div>
        ${
          p
            ? `<div class="section danger-zone">
          ${p.retired_at ? '' : `<button type="button" class="btn-sub" data-action="pl-retire" data-id="${p.id}">使用停止</button>`}
          <button type="button" class="btn-sub danger" data-action="pl-delete" data-id="${p.id}" ${used ? 'disabled' : ''}>削除</button>
          ${used ? '<div class="muted small">予定に使われたことのある施設は削除できません（使用停止にしてください）</div>' : ''}
          ${future.length ? `<div class="muted small">これからの予定 ${future.length} 件で使われています</div>` : ''}
        </div>`
            : ''
        }
        <div class="form-actions"><button type="button" class="btn-sub" data-modal="close">キャンセル</button><button class="btn-main" type="submit">保存</button></div>
      </form>`
  }
  /** 「＋ 施設を登録」（一覧）・「編集」（詳細）から、今の画面の上にモーダルで開く。事務局だけ */
  function openPlaceForm(id) {
    if (!S.isOffice(S.currentUser())) return UI.toast('施設を登録・直せるのは事務局です')
    const p = id ? S.place(Number(id)) : null
    if (id && !p) return UI.toast('施設が見つかりません')
    UI.modal({
      title: p ? '施設を直す' : '施設を登録する',
      body: form(p),
      after: (el) => refreshSimilar(el.querySelector('form[data-live="place"]')),
    })
  }
  App.action('pl-new', () => openPlaceForm(null))
  App.action('pl-edit', (el) => openPlaceForm(el.dataset.id))
  function refreshSimilar(f) {
    const box = f.querySelector('[data-similar]')
    const similar = S.similarPlaces(f.name.value, Number(f.dataset.id) || null)
    box.innerHTML = similar.length
      ? `<div class="status-line warn">${icon('warn')}似た名前の施設があります：${similar.map((p) => esc(p.name) + (p.retired_at ? '（使用停止）' : '')).join('、')}（登録はできます）</div>`
      : ''
  }
  document.addEventListener('input', (e) => {
    const f = e.target.closest('form[data-live="place"]')
    if (f && e.target.name === 'name') refreshSimilar(f)
  })
  App.action('submit:place', (f) => {
    const u = S.currentUser()
    const existing = f.dataset.id ? S.place(Number(f.dataset.id)) : null
    const v = {
      name: f.name.value.trim(),
      alias: f.alias.value.trim() || null,
      address: f.address.value.trim(),
      note: f.note.value.trim() || null,
    }
    const err = {}
    if (!v.name) err.name = '正式名称を 100 文字以内で入力してください'
    else if (S.db().places.some((p) => p.name === v.name && p.id !== (existing && existing.id)))
      err.name = '同じ正式名称の施設があります'
    if (!v.address) err.address = '住所を 200 文字以内で入力してください'
    f.querySelectorAll('.field-error').forEach((x) => (x.textContent = err[x.dataset.for] || ''))
    if (Object.keys(err).length) return
    const done = (p, noticed) => {
      UI.closeModal()
      UI.toast(noticed ? '保存して、連絡を送りました' : '保存しました')
      App.go(`#/places/${p.id}`)
    }
    if (!existing) return done(S.savePlace(v, u, null))
    const future = S.futureEventsUsing(existing.id)
    const nameOrAddr = v.name !== existing.name || v.address !== existing.address
    if (!nameOrAddr || !future.length) return done(S.savePlace(v, u, existing))
    // 正式名称・住所を変えて、これからの予定に使われているとき（facility.md 5.7）
    const club = future.some((e) => e.department_id == null)
    const to = club
      ? 'クラブ全体'
      : [...new Set(future.map((e) => S.department(e.department_id).name))].join('・')
    UI.dialog({
      title: '関係する人に知らせますか？',
      body: `
        <p>これからの予定 ${future.length} 件の場所の表示が変わります。知らせる先：<b>${esc(to)}</b></p>
        <label class="field">題名<input name="title" value="${esc(`施設の情報が変わりました：${v.name}`)}"></label>
        <label class="field">本文<textarea name="body" rows="3">${esc('施設の情報が変わりました。下の予定の場所を確かめてください。')}</textarea></label>
        <p class="muted small">変わった項目と対象の予定は、本文の下に自動で付きます。</p>`,
      ok: '保存して知らせる',
      extra: [{ label: '知らせずに保存', onClick: () => done(S.savePlace(v, u, existing)) }],
      onOk: (dlg, fail) => {
        if (!dlg.title.value.trim() || !dlg.body.value.trim())
          return fail('題名と本文を入力してください') || false
        done(
          S.savePlace(v, u, existing, {
            title: dlg.title.value.trim(),
            body: dlg.body.value.trim(),
          }),
          true,
        )
      },
    })
  })
  App.action('pl-retire', (el) => {
    const p = S.place(Number(el.dataset.id))
    const future = S.futureEventsUsing(p.id)
    if (future.length) {
      UI.dialog({
        title: '使用停止できません',
        body: `<p>これからの予定 ${future.length} 件で使われています。予定の場所を変えてから使用停止してください。</p><ul class="log-list">${future
          .slice(0, 10)
          .map(
            (e) =>
              `<li><a href="#/events/${e.id}">${esc(S.eventWhen(e))} ${esc(e.title)}</a> ${UI.scopeBadge(e.department_id)}</li>`,
          )
          .join(
            '',
          )}</ul>${future.length > 10 ? `<p class="muted">ほか ${future.length - 10} 件</p>` : ''}`,
        ok: '閉じる',
        cancel: false,
      })
      return
    }
    UI.dialog({
      title: '使用停止にする',
      body: '<p>予定の場所の候補と、指導者の施設の一覧に出なくなります。過去の予定の表示はそのままです。</p>',
      ok: '使用停止にする',
      danger: true,
      onOk: () => {
        p.retired_at = new Date().toISOString()
        S.save()
        UI.closeModal()
        UI.toast('使用停止にしました')
        App.go(`#/places/${p.id}`)
      },
    })
  })
  App.action('pl-delete', (el) => {
    const p = S.place(Number(el.dataset.id))
    if (S.anyEventsUsing(p.id)) return
    const d = S.db()
    const n = (rows) => rows.filter((x) => x.place_id === p.id).length
    UI.dialog({
      title: '施設を削除する',
      body: `<p>「${esc(p.name)}」を削除します。一緒に、状況 ${n(d.place_statuses)} 件・書き込み ${n(d.place_notes)} 件・写真 ${n(d.place_images)} 枚も消えます。元に戻せません。</p>`,
      ok: '削除する',
      danger: true,
      onOk: () => {
        S.deletePlace(p)
        UI.closeModal()
        UI.toast('削除しました')
        App.go('#/places')
      },
    })
  })

  App.route('/places', { title: '施設', back: true, allow: staff, render: list })
  App.route('/places/:id', { title: '施設の詳細', back: true, allow: staff, render: detail })
})(window)
