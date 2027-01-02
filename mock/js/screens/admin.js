/*
 * 会員の管理（事務局。6 つ目の 2 回目の PR）
 *   SCR-51 クラブと部門の管理・SCR-52 ユーザーの一覧・SCR-53 ユーザーの詳細・SCR-54 招待の一覧
 *   SCR-55 権限変更の記録・SCR-02 招待からの登録
 * 事務局のほかのロールが URL を開くと 404（organization.md 2 章）。
 * 決まり：organization.md、account.md 5.2、画面設計書 SCR-02・51〜55
 * 作成・編集は、今の画面の上に開くモーダルで入れる。確かめるダイアログは、モーダルの上に重ねる。
 */
;(function (root) {
  'use strict'

  const { esc, md, ymd, hm } = root.U
  const S = root.Store
  const UI = root.UI
  const App = root.App
  const F = root.Forms

  const office = (u) => S.isOffice(u)
  const phoneText = (p) => (p ? S.formatPhone(p) : '<span class="muted">未登録</span>')
  /** できないときの文（organization.md 11 章・account.md 11 章） */
  const ERR = {
    NOT_FOUND: 'ページが見つかりません',
    CONFLICT: 'ほかの人が先に変更しました。読み込み直してください',
    DEPARTMENT_NAME_TAKEN: '同じ名前の部門があります',
    DEPARTMENT_CLOSED: 'この部門は閉鎖されています',
    DEPARTMENT_ACTIVE: 'この部門は活動中です',
    DEPARTMENT_IN_USE: '記録が残っているため削除できません。閉鎖してください',
    ROLE_CONFLICT: '生徒と、事務局・指導者・保護者は兼ねられません',
    MEMBERSHIP_EXISTS: 'すでにこの所属があります',
    LAST_OFFICE: '事務局が 1 人もいなくなるため、できません',
    EMAIL_REQUIRED: 'メールアドレスのない人は、子どもの制限を外せません',
    FORMER_MEMBER: 'やめた人です。先にクラブに戻してください',
    ALREADY_MEMBER: 'この人はクラブに在籍しています',
    GUARDIAN_LINK_EXISTS: 'すでに結び付いています',
    FORBIDDEN: 'この操作はできません',
    ALREADY_REGISTERED: 'この人は登録済みです。部門やロールは、ユーザーの詳細で追加してください',
    INVITATION_EXISTS: '招待中です。招待の一覧で再送するか、取り消してください',
    INVITATION_CLOSED: 'この招待は、もう変更できません',
  }
  const errText = (res) => ERR[res.error] || 'できませんでした'
  /** ダイアログの中にエラーを出して、閉じない */
  function failWith(fail, message) {
    fail(message)
    return false
  }
  /** 名前（やめた人は印を付ける）。事務局は、やめた人の名前も見られる */
  const personLink = (p) =>
    p
      ? `<a href="#/admin/users/${p.id}">${esc(p.name)}</a>${p.deleted_at ? '<span class="muted small">（やめた人）</span>' : ''}`
      : '<span class="muted">（なし）</span>'
  const loginText = (p) => (p.email ? esc(p.email) : `ログイン ID：${esc(p.login_id)}`)
  // ダイアログの中のリンク：ダイアログを閉じてから移る（画面を描き直してもダイアログは閉じないため）
  App.action('dialog-go', (el) => {
    UI.closeDialog()
    UI.closeModal()
    App.go(el.getAttribute('href'))
  })

  // ---- 人を探して選ぶ欄（保護者・子・戻すときの保護者。SCR-32 と同じく入力中に候補を出す） ----
  const pickerField = (kind, exclude, label, note) => `
    <div class="field picker" data-kind="${kind}" data-exclude="${exclude.join(',')}">
      <span class="field-label">${esc(label)}</span>
      <input type="search" data-live="pick" placeholder="名前・ふりがなで探す" autocomplete="off" aria-label="${esc(label)}を探す">
      <input type="hidden" name="picked" value="">
      <div class="pick-chosen"></div>
      <div class="pick-list" role="listbox"></div>
      ${F.err('picked')}
      ${note ? `<span class="muted small">${note}</span>` : ''}
    </div>`
  const clearPickError = (box) =>
    (box.querySelector('.field-error[data-for="picked"]').textContent = '')
  document.addEventListener('input', (e) => {
    if (!e.target.matches('[data-live="pick"]')) return
    const box = e.target.closest('.picker')
    const exclude = box.dataset.exclude ? box.dataset.exclude.split(',').map(Number) : []
    const q = e.target.value
    if (!q.trim()) clearPickError(box)
    const list = S.pickCandidates(q, box.dataset.kind, exclude)
    box.querySelector('.pick-list').innerHTML = !q.trim()
      ? ''
      : list.length
        ? list
            .map(
              (p) =>
                `<button type="button" class="pick-item" data-action="pick-choose" data-id="${p.id}"><b>${esc(p.name)}</b> <span class="muted small">${esc(S.roleSummary(p))}</span></button>`,
            )
            .join('')
        : '<div class="muted small">見つかりません（在籍中の人だけを探せます）</div>'
  })
  App.action('pick-choose', (el) => {
    const box = el.closest('.picker')
    const p = S.user(Number(el.dataset.id))
    clearPickError(box)
    box.querySelector('[name="picked"]').value = String(p.id)
    box.querySelector('[data-live="pick"]').value = ''
    box.querySelector('.pick-list').innerHTML = ''
    box.querySelector('.pick-chosen').innerHTML =
      `<div class="chosen">選んだ人：<b>${esc(p.name)}</b> <span class="muted small">${esc(S.roleSummary(p))}</span> <button type="button" class="link" data-action="pick-clear">選び直す</button></div>`
  })
  App.action('pick-clear', (el) => {
    const box = el.closest('.picker')
    box.querySelector('[name="picked"]').value = ''
    box.querySelector('.pick-chosen').innerHTML = ''
    box.querySelector('[data-live="pick"]').focus()
  })
  const pickedUser = (f) => (f.picked && f.picked.value ? S.user(Number(f.picked.value)) : null)
  const formActions = (label, danger) =>
    `<div class="form-actions"><button type="button" class="btn-sub" data-modal="close">キャンセル</button><button class="btn-main ${danger ? 'danger' : ''}" type="submit">${esc(label)}</button></div>`

  // =====================================================================
  // SCR-51 クラブと部門の管理
  // =====================================================================
  App.route('/admin/departments', {
    title: 'クラブと部門',
    allow: office,
    back: true,
    render: (ctx) => {
      const club = S.db().club_settings
      const counts = S.clubCounts()
      const tab = ctx.query.tab === 'closed' ? 'closed' : 'active'
      const depts = S.sortedDepartments(tab === 'closed')
      const rows = depts
        .map((d) => {
          const n = S.deptMembers(d).length
          if (tab === 'closed')
            return `
            <div class="card pad dept-row">
              <div class="dept-row-main"><b>${esc(d.name)}</b><span class="muted small">${ymd(d.closed_at)} 閉鎖・所属していた人 ${n} 人</span></div>
              <div class="btn-row"><a class="btn-sub btn-small" href="${esc(UI.recordHref(d, 'calendar'))}">記録を見る</a><button class="btn-sub btn-small" data-action="dept-reopen" data-id="${d.id}">再開</button></div>
            </div>`
          return `
            <div class="card pad dept-row">
              <div class="dept-row-main"><b>${esc(d.name)}</b><span class="muted small">代表 ${phoneText(d.representative_phone)}・<a href="#/admin/users?dept=${d.id}">${n} 人</a></span></div>
              <div class="btn-row"><button class="btn-sub btn-small" data-action="dept-edit" data-id="${d.id}">編集</button><button class="btn-sub btn-small danger" data-action="dept-close" data-id="${d.id}">閉鎖</button></div>
            </div>`
        })
        .join('')
      return `
        <section class="section">
          <h2 class="section-title">クラブ</h2>
          <div class="card pad">
            <div class="card-title">${esc(club.name)}</div>
            <div class="kv"><span>代表番号</span><span>${phoneText(club.representative_phone)} <button class="btn-sub btn-small" data-action="club-phone">編集</button></span></div>
            <div class="kv"><span>会員</span><span>${counts.total} 人（うち<a href="#/admin/users?dept=none">部門なし ${counts.noDept} 人</a>）</span></div>
          </div>
        </section>
        <section class="section">
          <div class="section-head"><h2 class="section-title">部門</h2><button class="btn-main btn-inline" data-action="dept-new">＋ 部門を追加</button></div>
          <div class="segmented small-seg"><a class="${tab === 'active' ? 'on' : ''}" href="#/admin/departments">活動中</a><a class="${tab === 'closed' ? 'on' : ''}" href="#/admin/departments?tab=closed">閉鎖した部門</a></div>
          ${rows || `<div class="empty-line">${tab === 'closed' ? '閉鎖した部門はありません' : '部門はありません'}</div>`}
        </section>`
    },
  })

  App.action('club-phone', () => {
    const club = S.db().club_settings
    UI.modal({
      title: 'クラブの代表番号',
      body: `<form class="form" data-form="club-phone" novalidate>
        <label class="field">代表番号<input name="phone" type="tel" inputmode="tel" value="${esc(club.representative_phone ? S.formatPhone(club.representative_phone) : '')}">${F.err('phone')}
          <span class="muted small">0 から始まる 10〜11 桁（ハイフンはあってもなくてもかまいません）。空にすると連絡先に出しません</span></label>
        ${formActions('保存')}</form>`,
    })
  })
  App.action('submit:club-phone', (f) => {
    const res = S.updateClubPhone(S.currentUser(), f.phone.value)
    if (res.error) return F.showErrors(f, res.fields || {})
    UI.closeModal()
    UI.toast('保存しました')
    App.render()
  })

  function deptForm(d) {
    const usage = d ? S.deptUsage(d) : null
    const inUse = d && S.deptInUse(d)
    return `<form class="form" data-form="dept-save" data-id="${d ? d.id : ''}" novalidate>
      <label class="field">部門の名前<input name="name" maxlength="30" value="${esc(d ? d.name : '')}" placeholder="例：卓球部門">${F.err('name')}
        <span class="muted small">30 文字まで。閉鎖した部門を含めて、同じ名前の部門は作れません</span></label>
      <label class="field">代表番号（任意）<input name="phone" type="tel" inputmode="tel" value="${esc(d && d.representative_phone ? S.formatPhone(d.representative_phone) : '')}">${F.err('phone')}</label>
      ${
        d
          ? `<div class="danger-zone">
              <button type="button" class="btn-sub danger" data-action="dept-delete" data-id="${d.id}" ${inUse ? 'disabled' : ''}>この部門を削除</button>
              <span class="muted small">${
                inUse
                  ? `記録が残っているため削除できません。閉鎖してください（予定 ${usage.events}・連絡 ${usage.announcements}・質問 ${usage.questions}・Q&A ${usage.faqs}・所属 ${usage.memberships}・招待 ${usage.invitations}）`
                  : '作り間違えた部門だけを削除できます（予定・連絡・所属などが 1 件もないため）'
              }</span>
            </div>`
          : '<p class="muted small">保存すると、すぐに招待・所属の追加・予定の登録に使えます。</p>'
      }
      ${formActions('保存')}</form>`
  }
  App.action('dept-new', () => UI.modal({ title: '部門を追加', body: deptForm(null) }))
  App.action('dept-edit', (el) =>
    UI.modal({ title: '部門を直す', body: deptForm(S.department(Number(el.dataset.id))) }),
  )
  App.action('submit:dept-save', (f) => {
    const d = f.dataset.id ? S.department(Number(f.dataset.id)) : null
    const res = S.saveDepartment(S.currentUser(), { name: f.name.value, phone: f.phone.value }, d)
    if (res.error) return F.showErrors(f, res.fields || {})
    UI.closeModal()
    UI.toast(d ? '保存しました' : `${res.department.name}を追加しました`)
    App.render()
  })
  App.action('dept-delete', (el) => {
    const d = S.department(Number(el.dataset.id))
    UI.dialog({
      title: `${d.name}を削除しますか？`,
      body: '<p>元に戻せません。</p>',
      ok: '削除する',
      danger: true,
      onOk: (_, fail) => {
        const res = S.deleteDepartment(S.currentUser(), d)
        if (res.error) return failWith(fail, errText(res))
        UI.closeModal()
        UI.toast('削除しました')
        App.render()
      },
    })
  })

  App.action('dept-close', (el) => {
    const d = S.department(Number(el.dataset.id))
    const pre = S.closePreview(d, new Date())
    const lonely = pre.lonely
      .map(
        (p) =>
          `<li><a href="#/admin/users/${p.id}" data-action="dialog-go">${esc(p.name)}</a> <span class="muted small">${esc(S.roleSummary(p))}</span></li>`,
      )
      .join('')
    UI.dialog({
      title: `${d.name}を閉鎖しますか？`,
      body: `
        <ul class="plain-list">
          <li>所属している人：${pre.members.length} 人（うち、ほかの部門に所属がない人：${pre.lonely.length} 人）
            ${pre.lonely.length ? `<details class="small"><summary>ほかの部門に所属がない人を見る</summary><ul>${lonely}</ul><p class="muted">ほかの部門へ移すときは、名前を押してユーザーの詳細で所属を足します。移さなかった人は、部門なしのクラブ会員として残り、クラブ全体の予定・連絡は引き続き見られます。</p></details>` : ''}</li>
          <li>これからの予定：${pre.events.length} 件${pre.events.length ? ' → すべて中止になります（予定ごとの通知は送らず、下の連絡にまとめます）' : ''}</li>
          <li>過去の記録は消えず、事務局が見られます</li>
        </ul>
        <label class="field">所属している人に送る連絡<textarea name="message" rows="3" maxlength="1000">${esc(S.closeMessage(d, new Date()))}</textarea></label>
        <label class="field">確認のため部門名を入力<input name="confirm" autocomplete="off"><span class="muted small">「${esc(d.name)}」と入れると、閉鎖できます</span></label>`,
      ok: '閉鎖する',
      danger: true,
      onOk: (f, fail) => {
        const res = S.closeDepartment(S.currentUser(), d, {
          message: f.message.value,
          confirmName: f.confirm.value,
        })
        if (res.error)
          return failWith(fail, res.fields ? Object.values(res.fields)[0] : errText(res))
        UI.toast(
          `${d.name}を閉鎖しました（予定 ${res.canceled} 件を中止、${res.notified} 人に連絡）`,
        )
        App.go('#/admin/departments?tab=closed')
      },
    })
    // 部門名を入れるまで「閉鎖する」を押せない（間違えて閉鎖しないため）
    const form = document.querySelector('#dialog form')
    const ok = form.querySelector('[type=submit]')
    const sync = () => (ok.disabled = form.confirm.value.trim() !== d.name)
    form.confirm.addEventListener('input', sync)
    sync()
    form.message.focus()
  })
  App.action('dept-reopen', (el) => {
    const d = S.department(Number(el.dataset.id))
    UI.dialog({
      title: `${d.name}を再開しますか？`,
      body: `<p>所属していた ${S.deptMembers(d).length} 人が、再びこの部門を使えるようになります。</p><p class="muted small">閉鎖のときに中止にした予定は元に戻りません。通知も送りません（知らせたいときは、連絡を送ってください）。</p>`,
      ok: '再開する',
      onOk: (_, fail) => {
        const res = S.reopenDepartment(S.currentUser(), d)
        if (res.error) return failWith(fail, errText(res))
        UI.toast(`${d.name}を再開しました`)
        App.go('#/admin/departments')
      },
    })
  })

  // =====================================================================
  // SCR-52 ユーザーの一覧
  // =====================================================================
  const ROLE_FILTERS = [
    ['', 'すべてのロール'],
    ['OFFICE', '事務局'],
    ['COACH', '指導者'],
    ['GUARDIAN', '保護者'],
    ['STUDENT', '生徒'],
  ]
  App.route('/admin/users', {
    title: 'ユーザー',
    allow: office,
    back: true,
    actions: () => '<a class="btn-sub btn-small" href="#/admin/invitations?new=1">＋ 招待する</a>',
    render: (ctx) => {
      const q = ctx.query
      const former = q.status === 'former'
      const list = S.searchAdminUsers({
        q: '',
        dept: q.dept || '',
        role: q.role || '',
        status: q.status || '',
      })
      const opt = (value, label, current) =>
        `<option value="${esc(value)}" ${String(current || '') === String(value) ? 'selected' : ''}>${esc(label)}</option>`
      const rows = list
        .map(
          (p) => `
          <a class="card card-link adm-user-row" href="#/admin/users/${p.id}" data-name="${esc(`${p.name} ${p.name_kana}`)}">
            <div><b>${esc(p.name)}</b> <span class="muted small">${esc(p.name_kana)}</span></div>
            <div class="small">${p.deleted_at ? `<span class="badge badge-gray">やめた人</span> ${ymd(p.deleted_at)}` : esc(S.roleSummary(p))}</div>
            <div class="muted small">${loginText(p)}</div>
          </a>`,
        )
        .join('')
      return `
        <form class="user-filter" data-form="user-filter" novalidate>
          <input type="search" name="q" data-live="admin-users" value="${esc(q.q || '')}" placeholder="名前・ふりがなで絞り込む" aria-label="名前・ふりがなで絞り込む">
          <div class="filter-selects">
            <select name="status" data-action="user-filter" aria-label="在籍">
              ${opt('', '在籍中の人', q.status)}${opt('former', 'やめた人', q.status)}
            </select>
            <select name="dept" data-action="user-filter" aria-label="部門" ${former ? 'disabled' : ''}>
              ${opt('', 'すべての部門', q.dept)}${opt('none', '部門なしのクラブ会員', q.dept)}
              ${S.activeDepartments()
                .map((d) => opt(d.id, d.name, q.dept))
                .join('')}
            </select>
            <select name="role" data-action="user-filter" aria-label="ロール" ${former || q.dept === 'none' ? 'disabled' : ''}>
              ${ROLE_FILTERS.map(([v, l]) => opt(v, l, q.role)).join('')}
            </select>
          </div>
        </form>
        <p class="muted small" id="user-count">${list.length} 人</p>
        <div class="user-list">${rows || '<div class="empty-line">当てはまる人はいません</div>'}</div>`
    },
    after: (app, ctx) => {
      if (ctx.query.q) filterUserRows(ctx.query.q)
    },
  })
  const norm = (s) =>
    String(s || '')
      .replace(/[\s\u3000]/g, '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
  function filterUserRows(text) {
    const key = norm(text)
    let n = 0
    document.querySelectorAll('.adm-user-row').forEach((row) => {
      const hit = !key || norm(row.dataset.name).includes(key)
      row.style.display = hit ? '' : 'none'
      if (hit) n++
    })
    const c = document.getElementById('user-count')
    if (c) c.textContent = `${n} 人`
  }
  document.addEventListener('input', (e) => {
    if (e.target.matches('[data-live="admin-users"]')) filterUserRows(e.target.value)
  })
  App.action('user-filter', (el) => {
    const f = el.form
    const patch = { status: f.status.value, dept: f.dept.value, role: f.role.value, q: f.q.value }
    if (patch.status === 'former') Object.assign(patch, { dept: '', role: '' })
    if (patch.dept === 'none') patch.role = ''
    const x = new URLSearchParams()
    Object.entries(patch).forEach(([k, v]) => v && x.set(k, v))
    App.go(`#/admin/users${x.toString() ? `?${x}` : ''}`)
  })
  App.action('submit:user-filter', () => {})

  // =====================================================================
  // SCR-53 ユーザーの詳細
  // =====================================================================
  const target = (id) => S.user(Number(id))
  const disabledWhy = (why) => (why ? `disabled title="${esc(why)}"` : '')
  App.route('/admin/users/:id', {
    title: 'ユーザーの詳細',
    allow: office,
    back: true,
    actions: (ctx) =>
      `<a class="btn-sub btn-small" href="#/admin/role-logs?user=${esc(ctx.params.id)}">権限変更の記録</a>`,
    render: (ctx) => {
      const p = target(ctx.params.id)
      if (!p) return null
      const head = `
        <div class="card pad">
          <div class="card-title">${esc(p.name)} <span class="muted small">${esc(p.name_kana)}</span></div>
          <div class="muted">${loginText(p)}</div>
          ${
            p.deleted_at
              ? ''
              : `<div class="small">${esc(S.roleSummary(p))}</div>
          <div class="btn-row"><button class="btn-sub btn-small" data-action="adm-name" data-id="${p.id}">名前を直す</button></div>`
          }
        </div>`
      if (p.deleted_at)
        return `${head}
          <section class="section">
            <div class="card pad">
              <div class="kv"><span>状態</span><span><span class="badge badge-gray">やめた人</span>（${ymd(p.deleted_at)}）</span></div>
              <div class="btn-row"><button class="btn-main btn-inline" data-action="adm-rejoin" data-id="${p.id}">クラブに戻す</button></div>
              <p class="muted small">名前・${p.email ? 'メールアドレス' : 'ログイン ID'}・パスワードは前のままです。部門の所属・親子・グループは元に戻らないので、戻したあとに付けます。${p.email ? '' : 'メールアドレスのない人は、結び付ける保護者を選びます。'}</p>
            </div>
          </section>`
      return `${head}${membershipSection(p)}${familySection(p)}${childSection(p)}`
    },
  })

  function membershipSection(p) {
    const lastOffice = S.isOffice(p) && S.officeUsers().length <= 1
    const deptRows = S.rawMemberships(p)
      .filter((m) => m.department_id != null)
      .sort((a, b) => a.department_id - b.department_id)
      .map((m) => {
        const d = S.department(m.department_id)
        const c = S.removeCheck(p, m)
        return `
          <div class="mem-row">
            <span>${esc(d.name)}${d.closed_at ? '<span class="muted small">（閉鎖）</span>' : ''}</span>
            <span>${esc(S.ROLE_LABEL[m.role])}</span>
            <button class="btn-sub btn-small" data-action="adm-mem-remove" data-id="${p.id}" data-m="${m.id}" ${disabledWhy(c.error && ERR[c.error])}>外す</button>
          </div>
          ${c.error ? `<div class="muted small right">${esc(ERR[c.error])}</div>` : ''}`
      })
      .join('')
    const canAdd = S.activeDepartments().some((d) => S.allowedDeptRoles(p, d.id).length)
    const officeRow = S.rawMemberships(p).find((m) => m.role === 'OFFICE')
    const officeBlock = officeRow
      ? `<div class="mem-row"><span>事務局</span><span></span><button class="btn-sub btn-small" data-action="adm-mem-remove" data-id="${p.id}" data-m="${officeRow.id}" ${disabledWhy(lastOffice && ERR.LAST_OFFICE)}>事務局から外す</button></div>
         ${lastOffice ? '<div class="muted small right">事務局が 1 人もいなくなるため外せません</div>' : ''}`
      : S.isChild(p)
        ? '<div class="muted small">子どものアカウントは、事務局にできません</div>'
        : `<div class="mem-row"><span>事務局</span><span></span><button class="btn-sub btn-small" data-action="adm-office-add" data-id="${p.id}">事務局にする</button></div>`
    const since = S.memberSince(p)
    return `
      <section class="section">
        <h2 class="section-title">所属</h2>
        <div class="card pad">
          <div class="mem-row"><span>クラブ会員</span><span class="muted small">${since ? `${ymd(since)}〜` : ''}</span>
            <button class="btn-sub btn-small danger" data-action="adm-leave" data-id="${p.id}" ${disabledWhy(lastOffice && ERR.LAST_OFFICE)}>クラブをやめる</button></div>
          ${lastOffice ? '<div class="muted small right">事務局が 1 人もいなくなるため、やめさせられません</div>' : ''}
          <h3 class="sub-title">所属している部門</h3>
          ${deptRows || '<div class="muted small">部門の所属はありません（部門なしのクラブ会員）</div>'}
          ${canAdd ? `<div class="btn-row"><button class="btn-sub" data-action="adm-mem-add" data-id="${p.id}">＋ 部門の所属を追加</button></div>` : ''}
          <h3 class="sub-title">事務局</h3>
          ${officeBlock}
        </div>
      </section>`
  }

  function familySection(p) {
    if (S.isChild(p)) {
      const rows = S.guardians(p)
        .map((g) => {
          const c = S.unlinkCheck(p, g)
          return `<div class="mem-row"><span>保護者：${personLink(g)}</span><span></span>
            <button class="btn-sub btn-small" data-action="adm-unlink" data-child="${p.id}" data-guardian="${g.id}" ${disabledWhy(c.error && ERR[c.error])}>外す</button></div>
            ${c.error ? `<div class="muted small right">${esc(ERR[c.error])}</div>` : ''}`
        })
        .join('')
      return `
        <section class="section">
          <h2 class="section-title">親子</h2>
          <div class="card pad">
            ${rows || '<div class="muted small">結び付いた保護者はいません</div>'}
            <div class="btn-row"><button class="btn-sub" data-action="adm-link" data-id="${p.id}" data-kind="guardian">＋ 保護者を結び付ける</button></div>
          </div>
        </section>`
    }
    const rows = S.children(p)
      .map(
        (
          c,
        ) => `<div class="mem-row"><span>子：${personLink(c)} <span class="muted small">${esc(S.roleSummary(c))}</span></span><span></span>
          <button class="btn-sub btn-small" data-action="adm-unlink" data-child="${c.id}" data-guardian="${p.id}" ${disabledWhy(S.unlinkCheck(c, p).error && ERR.EMAIL_REQUIRED)}>外す</button></div>
          ${S.unlinkCheck(c, p).error ? `<div class="muted small right">${esc(ERR.EMAIL_REQUIRED)}</div>` : ''}`,
      )
      .join('')
    return `
      <section class="section">
        <h2 class="section-title">親子</h2>
        <div class="card pad">
          ${rows || '<div class="muted small">結び付いた子はいません</div>'}
          <div class="btn-row"><button class="btn-sub" data-action="adm-link" data-id="${p.id}" data-kind="child">＋ 子を結び付ける</button></div>
        </div>
      </section>`
  }

  function childSection(p) {
    if (!S.isChild(p)) return ''
    return `
      <section class="section">
        <h2 class="section-title">子どものアカウント</h2>
        <div class="card pad">
          ${p.email ? '' : `<div class="btn-row"><button class="btn-sub" data-action="adm-child-pw" data-id="${p.id}">パスワードを設定し直す</button></div>`}
          <p class="muted small">${p.email ? 'メールアドレスのある子は、ログイン画面の「パスワードを忘れた方」から自分で再設定します。' : '新しいパスワードは、アプリからは送りません。保護者か本人に伝えてください。'}</p>
        </div>
      </section>`
  }

  // 所属を追加する：部門とロールを選ぶ → 確かめる
  function roleRadios(p, deptId) {
    const roles = S.allowedDeptRoles(p, deptId)
    if (!roles.length)
      return '<div class="muted small">この部門に付けられるロールはありません</div>'
    return roles
      .map(
        (r, i) =>
          `<label class="check"><input type="radio" name="role" value="${r}" ${i === 0 ? 'checked' : ''}> ${S.ROLE_LABEL[r]}</label>`,
      )
      .join('')
  }
  App.action('adm-mem-add', (el) => {
    const p = target(el.dataset.id)
    const depts = S.activeDepartments().filter((d) => S.allowedDeptRoles(p, d.id).length)
    UI.modal({
      title: `${p.name}さんの所属を追加`,
      body: `<form class="form" data-form="adm-mem-add" data-id="${p.id}" novalidate>
        <label class="field">部門<select name="dept">${depts.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select></label>
        <div class="field"><span class="field-label">ロール</span><div class="role-radios">${roleRadios(p, depts[0].id)}</div>
          <span class="muted small">${S.hasAdultRole(p) ? '事務局・指導者・保護者のロールを持つ人は、生徒にできません' : S.isChild(p) ? '子どものアカウントには、生徒のロールだけを付けられます' : '生徒のロールを付けると、子どものアカウントになります'}</span></div>
        ${formActions('追加')}</form>`,
      after: (m) => {
        const f = m.querySelector('form')
        f.dept.addEventListener('change', () => {
          f.querySelector('.role-radios').innerHTML = roleRadios(p, Number(f.dept.value))
        })
      },
    })
  })
  App.action('submit:adm-mem-add', (f) => {
    const p = target(f.dataset.id)
    const d = S.department(Number(f.dept.value))
    const r = f.querySelector('input[name="role"]:checked')
    if (!r) return
    const role = r.value
    const childNote =
      role === 'STUDENT' && !S.isChild(p)
        ? `<p>${esc(p.name)}さんは子どものアカウントになり、見ることと自分の出欠の回答だけができるようになります。</p>`
        : ''
    UI.dialog({
      title: '所属を追加しますか？',
      body: `<p>${esc(p.name)}さんを${esc(d.name)}の${S.ROLE_LABEL[role]}にします。</p>${childNote}<p class="muted small">権限変更の記録に残ります。</p>`,
      ok: '追加する',
      onOk: (_, fail) => {
        const res = S.addMembership(S.currentUser(), p, d.id, role)
        if (res.error) return failWith(fail, errText(res))
        UI.closeModal()
        UI.toast('所属を追加しました')
        App.render()
      },
    })
  })
  App.action('adm-office-add', (el) => {
    const p = target(el.dataset.id)
    UI.dialog({
      title: '事務局にしますか？',
      body: `<p>${esc(p.name)}さんを事務局にします。すべての部門と管理の画面を見られるようになります。</p><p class="muted small">権限変更の記録に残ります。</p>`,
      ok: '事務局にする',
      onOk: (_, fail) => {
        const res = S.addMembership(S.currentUser(), p, null, 'OFFICE')
        if (res.error) return failWith(fail, errText(res))
        UI.toast('事務局にしました')
        App.render()
      },
    })
  })
  App.action('adm-mem-remove', (el) => {
    const p = target(el.dataset.id)
    const m = S.db().memberships.find((x) => x.id === Number(el.dataset.m))
    if (!m) return App.render()
    const c = S.removeCheck(p, m)
    if (c.error) return UI.toast(errText(c))
    const what = S.roleText(m.department_id, m.role)
    const self = m.role === 'OFFICE' && p.id === S.currentUser().id
    UI.dialog({
      title: '所属を外しますか？',
      body: `<p>${esc(p.name)}さんを${esc(what)}から外します。</p>
        ${c.becomesAdult ? `<p>${esc(p.name)}さんは子どもの制限がなくなります（大人のアカウントになり、メールアドレスでログインします）。</p>` : ''}
        ${self ? '<p><strong>自分を事務局から外すと、管理の画面を開けなくなります。</strong></p>' : ''}
        <p class="muted small">権限変更の記録に残ります。</p>`,
      ok: '外す',
      danger: true,
      onOk: (_, fail) => {
        const res = S.removeMembership(S.currentUser(), p, m)
        if (res.error) return failWith(fail, errText(res))
        UI.toast('外しました')
        if (res.selfOfficeRemoved) return App.go('#/')
        App.render()
      },
    })
  })

  // クラブをやめる（子ごとに「一緒にやめる／残す」を選ぶ）
  App.action('adm-leave', (el) => {
    const p = target(el.dataset.id)
    const pre = S.leavePreview(p)
    const self = p.id === S.currentUser().id
    const kids = pre.kids
      .map(
        (k) => `
        <div class="kid-choice">
          <b>${esc(k.child.name)}</b> <span class="muted small">${esc(S.roleSummary(k.child))}</span>
          <div class="radio-row">
            <label class="check"><input type="radio" name="kid-${k.child.id}" value="leave" ${k.choice === 'leave' ? 'checked' : ''}> 一緒にやめる</label>
            <label class="check"><input type="radio" name="kid-${k.child.id}" value="stay" ${k.choice === 'stay' && k.canStay ? 'checked' : ''} ${k.canStay ? '' : 'disabled'}> 残す</label>
          </div>
          ${!k.canStay ? '<div class="muted small">保護者がいなくなる部門なしの子で、メールアドレスがないため、残せません</div>' : k.adultIfStay ? '<div class="muted small">残すと保護者がいなくなり、子どもの制限がなくなります（メールアドレスでログインします）</div>' : k.choice === 'stay' ? '<div class="muted small">ほかに保護者が結び付いています</div>' : ''}
        </div>`,
      )
      .join('')
    UI.dialog({
      title: `${p.name}さんをクラブから外します`,
      body: `
        <ul class="plain-list">
          <li>部門の所属 ${pre.deptCount} 件と、グループ ${pre.groupCount} 件からも外れます</li>
          <li>すべての端末でログインが切れ、ログインできなくなります</li>
          <li>個別メッセージは残り、相手は読めますが、送れなくなります</li>
        </ul>
        ${kids ? `<h3 class="sub-title">お子さん</h3>${kids}` : ''}
        ${self ? '<p><strong>自分をやめさせると、その場でログインが切れます。</strong></p>' : ''}`,
      ok: 'やめる',
      danger: true,
      onOk: (f, fail) => {
        const choices = {}
        for (const k of pre.kids) {
          const r = f.querySelector(`input[name="kid-${k.child.id}"]:checked`)
          choices[k.child.id] = r ? r.value : 'leave'
        }
        const res = S.leaveClub(S.currentUser(), p, choices)
        if (res.error) return failWith(fail, errText(res))
        if (res.self) {
          UI.toast('クラブをやめました。ログインが切れました')
          return App.go('#/login')
        }
        UI.toast(`${res.left.map((x) => x.name).join('・')}さんがクラブをやめました`)
        App.render()
      },
    })
  })
  App.action('adm-rejoin', (el) => {
    const p = target(el.dataset.id)
    if (p.email) {
      UI.dialog({
        title: 'クラブに戻しますか？',
        body: `<p>${esc(p.name)}さんをクラブに戻します。部門の所属は、このあと付けてください。</p><p class="muted small">本人に「クラブに戻りました。前のパスワードでログインできます」のメールを送ります（プロトタイプでは届きません）。</p>`,
        ok: '戻す',
        onOk: (_, fail) => {
          const res = S.rejoinClub(S.currentUser(), p, null)
          if (res.error) return failWith(fail, errText(res))
          UI.toast(`${p.name}さんをクラブに戻しました`)
          App.render()
        },
      })
      return
    }
    UI.modal({
      title: `${p.name}さんをクラブに戻す`,
      body: `<form class="form" data-form="adm-rejoin" data-id="${p.id}" novalidate>
        <p class="small">メールアドレスのない人（ログイン ID：${esc(p.login_id)}）なので、結び付ける保護者を選びます。子どものアカウントとして戻ります。</p>
        ${pickerField('guardian', [p.id], '結び付ける保護者', '在籍中の大人から選びます')}
        ${formActions('戻す')}</form>`,
    })
  })
  App.action('submit:adm-rejoin', (f) => {
    const p = target(f.dataset.id)
    const g = pickedUser(f)
    if (!g) return F.showErrors(f, { picked: '結び付ける保護者を選んでください' })
    const res = S.rejoinClub(S.currentUser(), p, g)
    if (res.error)
      return F.showErrors(f, { picked: res.fields ? res.fields.guardian : errText(res) })
    UI.closeModal()
    UI.toast(`${p.name}さんをクラブに戻しました（保護者：${g.name}さん）`)
    App.render()
  })

  // 親子を結び付ける・外す
  App.action('adm-link', (el) => {
    const p = target(el.dataset.id)
    const kind = el.dataset.kind // guardian：p の保護者を選ぶ / child：p の子を選ぶ
    const linked = kind === 'guardian' ? S.guardians(p) : S.children(p)
    UI.modal({
      title:
        kind === 'guardian' ? `${p.name}さんの保護者を結び付ける` : `${p.name}さんの子を結び付ける`,
      body: `<form class="form" data-form="adm-link" data-id="${p.id}" data-kind="${kind}" novalidate>
        ${pickerField(kind, [p.id, ...linked.map((x) => x.id)], kind === 'guardian' ? '保護者' : '子', kind === 'guardian' ? '在籍中の大人から選びます。子どものアカウントは保護者になれません' : '事務局・指導者・保護者のロールを持つ人は、子の候補に出ません')}
        ${formActions('結び付ける')}</form>`,
    })
  })
  App.action('submit:adm-link', (f) => {
    const p = target(f.dataset.id)
    const x = pickedUser(f)
    if (!x) return F.showErrors(f, { picked: '人を選んでください' })
    const [child, guardian] = f.dataset.kind === 'guardian' ? [p, x] : [x, p]
    UI.dialog({
      title: '親子を結び付けますか？',
      body: `<p>${esc(guardian.name)}さんを、${esc(child.name)}さんの保護者として結び付けます。</p>
        ${S.isChild(child) ? '' : `<p>${esc(child.name)}さんは子どものアカウントになり、見ることと自分の出欠の回答だけができるようになります。</p>`}
        <p class="muted small">権限変更の記録に残ります。</p>`,
      ok: '結び付ける',
      onOk: (_, fail) => {
        const res = S.linkGuardian(S.currentUser(), child, guardian)
        if (res.error) return failWith(fail, errText(res))
        UI.closeModal()
        UI.toast('結び付けました')
        App.render()
      },
    })
  })
  App.action('adm-unlink', (el) => {
    const child = target(el.dataset.child)
    const guardian = target(el.dataset.guardian)
    const c = S.unlinkCheck(child, guardian)
    if (c.error) return UI.toast(errText(c))
    UI.dialog({
      title: '親子の結び付きを外しますか？',
      body: `<p>${esc(child.name)}さんと、保護者の${esc(guardian.name)}さんの結び付きを外します。</p>
        ${c.becomesAdult ? `<p>${esc(child.name)}さんは子どもの制限がなくなります（大人のアカウントになり、メールアドレスでログインします）。</p>` : ''}
        <p class="muted small">権限変更の記録に残ります。</p>`,
      ok: '外す',
      danger: true,
      onOk: (_, fail) => {
        const res = S.unlinkGuardian(S.currentUser(), child, guardian)
        if (res.error) return failWith(fail, errText(res))
        UI.toast('外しました')
        App.render()
      },
    })
  })

  // 名前を直す（大人・子ども）
  App.action('adm-name', (el) => {
    const p = target(el.dataset.id)
    const self = p.id === S.currentUser().id
    const who = S.isChild(p) && S.guardians(p).length ? '本人と保護者' : '本人'
    UI.modal({
      title: `${p.name}さんの名前を直す`,
      body: `<form class="form" data-form="adm-name" data-id="${p.id}" novalidate>${F.nameFields(p)}
        <div class="notice small">${self ? '保存すると、権限変更の記録に残ります。' : `保存すると、${who}にお知らせが届き、権限変更の記録に残ります。`}</div>
        ${formActions('保存')}</form>`,
    })
  })
  App.action('submit:adm-name', (f) => {
    const res = S.renameByOffice(S.currentUser(), target(f.dataset.id), F.nameValues(f))
    if (res.error === 'VALIDATION_ERROR') return F.showErrors(f, res.fields)
    if (res.error) return UI.toast(errText(res))
    UI.closeModal()
    UI.toast('保存しました')
    App.render()
  })
  App.action('adm-child-pw', (el) => {
    const p = target(el.dataset.id)
    UI.modal({
      title: `${p.name}さんのパスワードを設定し直す`,
      body: `<form class="form" data-form="adm-child-pw" data-id="${p.id}" novalidate>
        <p class="muted small">ログイン ID：${esc(p.login_id)}</p>
        ${F.passwordFields()}
        <div class="notice small">この子はすべての端末でログインが切れます。新しいパスワードは、保護者か本人に伝えてください。</div>
        ${formActions('設定し直す')}</form>`,
    })
  })
  App.action('submit:adm-child-pw', (f) => {
    const res = S.resetPasswordByOffice(S.currentUser(), target(f.dataset.id), {
      password: f.password.value,
      confirm: f.confirm.value,
    })
    if (res.error === 'VALIDATION_ERROR') return F.showErrors(f, res.fields)
    if (res.error) return UI.toast(errText(res))
    UI.closeModal()
    UI.toast('パスワードを設定し直しました')
  })

  // =====================================================================
  // SCR-54 招待の一覧
  // =====================================================================
  const STATUS_TABS = [
    ['', 'すべて'],
    ['PENDING', '未登録'],
    ['EXPIRED', '期限切れ'],
    ['ACCEPTED', '登録済み'],
    ['REVOKED', '取り消し'],
  ]
  function invitationRow(inv, now) {
    const st = S.invitationStatus(inv, now)
    const g = inv.guardian_id ? S.user(inv.guardian_id) : null
    const open = st === 'PENDING' || st === 'EXPIRED'
    const status = {
      PENDING: inv.sent_at
        ? `<span class="badge badge-blue">未登録</span> ${md(inv.expires_at)} ${hm(inv.expires_at)} まで`
        : '<span class="badge badge-blue">未登録</span> <span class="warn-text">メールを送れませんでした</span>',
      EXPIRED: `<span class="badge badge-gray">期限切れ</span> ${md(inv.expires_at)} に切れました${inv.sent_at ? '' : ' <span class="warn-text">メールを送れませんでした</span>'}`,
      ACCEPTED: `<span class="badge badge-green">登録済み</span> ${ymd(inv.accepted_at)}${inv.accepted_user_id ? `・${personLink(S.user(inv.accepted_user_id))}` : ''}`,
      REVOKED: `<span class="badge badge-gray">取り消し</span> ${ymd(inv.revoked_at)}`,
    }[st]
    return `
      <div class="card pad inv-row">
        <div class="inv-email"><b>${esc(inv.email)}</b></div>
        <div class="small">${esc(S.inviteLabel(inv))}${g ? `・保護者：${personLink(g)}` : ''}</div>
        <div class="small">${status}</div>
        <div class="muted small">招待した人：${inv.invited_by ? esc(S.user(inv.invited_by).name) : '管理用のコマンド'}・${ymd(inv.created_at)}</div>
        ${
          open
            ? `<div class="btn-row">
                ${st === 'PENDING' && inv.sent_at ? `<a class="btn-sub btn-small demo-link-btn" href="#/invite/${esc(inv.token)}">（デモ）届いたメールのリンクを開く</a>` : ''}
                <button class="btn-sub btn-small" data-action="inv-resend" data-id="${inv.id}">再送</button>
                <button class="btn-sub btn-small danger" data-action="inv-revoke" data-id="${inv.id}">取り消す</button>
              </div>`
            : ''
        }
      </div>`
  }
  App.route('/admin/invitations', {
    title: '招待',
    allow: office,
    back: true,
    actions: () => '<button class="btn-main btn-small" data-action="inv-new">＋ 招待する</button>',
    render: (ctx) => {
      const status = STATUS_TABS.some(([v]) => v === ctx.query.status) ? ctx.query.status : ''
      const list = S.invitations(status, ctx.now)
      return `
        <div class="chip-filter">
          ${STATUS_TABS.map(([v, l]) => `<a class="${status === v ? 'on' : ''}" href="#/admin/invitations${v ? `?status=${v}` : ''}">${l}</a>`).join('')}
        </div>
        ${list.map((inv) => invitationRow(inv, ctx.now)).join('') || '<div class="empty-line">当てはまる招待はありません</div>'}
        <p class="muted small">招待のリンクは 7 日間使えます。期限切れの招待も、再送すると新しいリンクで送り直せます。</p>`
    },
    after: (app, ctx) => {
      // ユーザーの一覧の「＋ 招待する」から来たときは、招待のモーダルを開く（URL からは消す）
      if (ctx.query.new) {
        history.replaceState(history.state, '', '#/admin/invitations')
        openInvite()
      }
    },
  })

  function inviteRoleRadios(deptId) {
    return S.inviteRoles(deptId)
      .map(
        (r, i) =>
          `<label class="check"><input type="radio" name="role" value="${r}" ${i === 0 ? 'checked' : ''}> ${S.ROLE_LABEL[r]}</label>`,
      )
      .join('')
  }
  function openInvite() {
    const depts = S.activeDepartments()
    UI.modal({
      title: '招待する',
      body: `<form class="form" data-form="inv-new" novalidate>
        <label class="field">メールアドレス<input name="email" type="email" inputmode="email" autocomplete="off">${F.err('email')}</label>
        <label class="field">範囲<select name="department_id">
          <option value="">部門なし</option>
          ${depts.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}
        </select>${F.err('department_id')}</label>
        <div class="field"><span class="field-label">ロール</span><div class="role-radios">${inviteRoleRadios(null)}</div>${F.err('role')}
          <span class="muted small">部門なしは「クラブ会員・事務局」、部門は「指導者・保護者・生徒」から選びます。2 つ目の所属は、登録のあとにユーザーの詳細で足します</span></div>
        <div class="inv-guardian">${pickerField('guardian', [], '保護者と結び付ける（任意）', '生徒・クラブ会員の子どもを招待するときに選べます。あとから結び付けることもできます')}</div>
        ${F.err('guardian')}
        <div class="form-error" role="alert"></div>
        ${formActions('招待のメールを送る')}</form>`,
      after: (m) => {
        const f = m.querySelector('form')
        const sync = () => {
          const r = f.querySelector('input[name="role"]:checked')
          f.querySelector('.inv-guardian').hidden = !(r && S.inviteTakesGuardian(r.value))
        }
        f.department_id.addEventListener('change', () => {
          f.querySelector('.role-radios').innerHTML = inviteRoleRadios(
            f.department_id.value ? Number(f.department_id.value) : null,
          )
          sync()
        })
        f.addEventListener('change', (e) => e.target.name === 'role' && sync())
        sync()
      },
    })
  }
  App.action('inv-new', () => openInvite())
  App.action('submit:inv-new', (f) => {
    const r = f.querySelector('input[name="role"]:checked')
    const takes = r && S.inviteTakesGuardian(r.value)
    const g = takes ? pickedUser(f) : null
    const res = S.createInvitation(S.currentUser(), {
      email: f.email.value,
      department_id: f.department_id.value,
      role: r ? r.value : '',
      guardian_id: g ? g.id : null,
      guardian_unpicked: takes && !g && f.querySelector('[data-live="pick"]').value.trim() !== '',
    })
    F.showErrors(f, res.fields || {})
    const top = f.querySelector('.form-error')
    top.innerHTML = ''
    if (res.error === 'VALIDATION_ERROR') return
    if (res.error) {
      top.innerHTML = `${esc(errText(res))}${res.user ? ` <a href="#/admin/users/${res.user.id}" data-action="dialog-go">${esc(res.user.name)}さんの詳細を開く</a>` : ''}`
      return
    }
    UI.closeModal()
    App.render()
    sentDialog(res.invitation, '招待のメールを送りました')
  })
  /** 送ったあと：本番ではメールで届くリンクを、デモではここから開ける */
  function sentDialog(inv, title) {
    UI.dialog({
      title,
      body: `<p>${esc(inv.email)} に、${esc(S.inviteLabel(inv))}としての招待を送りました。リンクは 7 日間使えます。</p>
        <div class="demo-box">
          <div class="demo-link">（デモ）本番では、ここから先はメールで届きます</div>
          <a class="btn-sub" href="#/invite/${esc(inv.token)}" data-action="dialog-go">届いたメールのリンクを開く</a>
          <div class="muted small">事務局のままで開くと、「ログアウトしてから登録に進む」の案内が出ます。</div>
        </div>`,
      ok: '閉じる',
      cancel: false,
    })
  }
  App.action('inv-resend', (el) => {
    const inv = S.invitation(Number(el.dataset.id))
    UI.dialog({
      title: '招待を再送しますか？',
      body: `<p>${esc(inv.email)} に、新しいリンクを送ります。期限は 7 日後に戻ります。</p><p><strong>前に送ったリンクは使えなくなります。</strong></p>`,
      ok: '再送する',
      onOk: (_, fail) => {
        const res = S.resendInvitation(S.currentUser(), inv)
        if (res.error) return failWith(fail, errText(res))
        App.render()
        setTimeout(() => sentDialog(inv, '招待を再送しました'), 0)
      },
    })
  })
  App.action('inv-revoke', (el) => {
    const inv = S.invitation(Number(el.dataset.id))
    UI.dialog({
      title: '招待を取り消しますか？',
      body: `<p>${esc(inv.email)} への招待のリンクを、すぐに使えなくします。</p>`,
      ok: '取り消す',
      danger: true,
      onOk: (_, fail) => {
        const res = S.revokeInvitation(S.currentUser(), inv)
        if (res.error) return failWith(fail, errText(res))
        UI.toast('招待を取り消しました')
        App.render()
      },
    })
  })

  // =====================================================================
  // SCR-02 招待からの登録
  // =====================================================================
  App.route('/invite/:token', {
    title: '招待からの登録',
    public: true,
    anyone: true,
    render: (ctx) => {
      if (ctx.user)
        return `
          <div class="login">
            <h1 class="login-title">招待からの登録</h1>
            <div class="notice">いまは${esc(ctx.user.name)}さんでログインしています。招待からの登録は、ログアウトしてから進みます。</div>
            <button class="btn-main" data-action="invite-logout">ログアウトして登録に進む</button>
            <p><a href="${App.homeHash(ctx.user)}">ログインしたままホームへ戻る</a></p>
          </div>`
      const inv = S.inviteTarget(ctx.params.token)
      if (!inv)
        return `
          <div class="login">
            <h1 class="login-title">招待からの登録</h1>
            <div class="notice">この招待は使えません。事務局にお問い合わせください。</div>
            <p><a href="#/login">ログインへ</a></p>
          </div>`
      const label = S.inviteLabel(inv)
      return `
        <div class="login">
          <h1 class="login-title">ようこそ</h1>
          <p class="login-club">${esc(S.db().club_settings.name)}の「${esc(label)}」として招待されています。</p>
          <form class="form" data-form="invite-accept" data-token="${esc(ctx.params.token)}" novalidate>
            <label class="field">メールアドレス<input value="${esc(inv.email)}" readonly aria-readonly="true"><span class="muted small">変更できません</span></label>
            ${F.nameFields(null)}
            ${F.passwordFields().replace(/新しいパスワード/g, 'パスワード')}
            <button class="btn-main" type="submit">登録する</button>
          </form>
        </div>`
    },
  })
  App.action('invite-logout', () => {
    S.disablePush()
    S.setSession(null)
    App.render()
  })
  App.action('submit:invite-accept', (f) => {
    const res = S.acceptInvitation(f.dataset.token, {
      ...F.nameValues(f),
      password: f.password.value,
      confirm: f.confirm.value,
    })
    if (res.error === 'INVALID_TOKEN') return App.render()
    if (res.error) return F.showErrors(f, res.fields)
    const u = res.user
    UI.toast(`登録しました。${u.name}さん、ようこそ`)
    App.go(App.homeHash(u))
    // 保護者と会員には、子どものアカウントの案内を出す（SCR-41 へ）
    if (S.canCreateChild(u))
      UI.dialog({
        title: 'お子さんのアカウントを作りますか？',
        body: '<p>メールアドレスのないお子さんは、ここで作るログイン ID とパスワードでログインします。あとから「子どものアカウント」でも作れます。</p>',
        ok: '作る',
        cancel: 'あとで',
        onOk: () => App.go('#/settings/children'),
      })
  })

  // =====================================================================
  // SCR-55 権限変更の記録
  // =====================================================================
  const PAGE = 50
  function logText(l) {
    const rel = l.related_user_id ? S.user(l.related_user_id) : null
    switch (l.action) {
      case 'GRANT':
        return `<span class="badge badge-green">付けた</span> ${esc(S.roleText(l.department_id, l.role))}`
      case 'REVOKE':
        return `<span class="badge badge-gray">外した</span> ${esc(S.roleText(l.department_id, l.role))}`
      case 'LINK':
        return `<span class="badge badge-blue">親子を結び付けた</span> 保護者：${personLink(rel)}`
      case 'UNLINK':
        return `<span class="badge badge-gray">親子を外した</span> 保護者：${personLink(rel)}`
      case 'PASSWORD_RESET':
        return '<span class="badge badge-orange">パスワードを設定し直した</span>'
      case 'RENAME':
        return `<span class="badge badge-orange">名前を直した</span> ${esc(l.name_before)} → ${esc(l.name_after)}`
      default:
        return esc(l.action)
    }
  }
  App.route('/admin/role-logs', {
    title: '権限変更の記録',
    allow: office,
    back: true,
    render: (ctx) => {
      const who = ctx.query.user ? S.user(Number(ctx.query.user)) : null
      if (ctx.query.user && !who) return null
      const q = ctx.query.q || ''
      let logs = S.roleLogs(who ? who.id : null)
      if (!who && q) {
        const key = norm(q)
        const hit = (id) => {
          const p = id && S.user(id)
          return p && (norm(p.name).includes(key) || norm(p.name_kana).includes(key))
        }
        logs = logs.filter((l) => hit(l.target_user_id) || hit(l.related_user_id))
      }
      const limit = Math.max(PAGE, Number(ctx.query.limit) || PAGE)
      const shown = logs.slice(0, limit)
      const more = new URLSearchParams(ctx.query)
      more.set('limit', String(limit + PAGE))
      return `
        ${
          who
            ? `<div class="card pad filter-now">${personLink(who)}さんの記録（対象の人・結び付いた保護者として）<a class="btn-sub btn-small" href="#/admin/role-logs">すべての人の記録</a></div>`
            : `<form class="form-inline" data-form="role-log-filter" novalidate>
                <input type="search" name="q" value="${esc(q)}" placeholder="対象の人の名前で絞り込む" aria-label="対象の人の名前で絞り込む">
                <button class="btn-sub" type="submit">絞り込む</button>
              </form>`
        }
        <p class="muted small">${logs.length} 件（新しい順）。記録は追加だけで、だれも直したり消したりできません。</p>
        <div class="role-log-list">
          ${
            shown
              .map((l) => {
                const t = S.user(l.target_user_id)
                const a = l.actor_id ? S.user(l.actor_id) : null
                return `
                <div class="log-row">
                  <div class="log-when">${ymd(l.created_at)} ${hm(l.created_at)}</div>
                  <div class="log-main"><b>${personLink(t)}</b> ${logText(l)}</div>
                  <div class="muted small">操作した人：${a ? esc(a.name) : '管理用のコマンド（最初の事務局）'}</div>
                </div>`
              })
              .join('') || '<div class="empty-line">記録はありません</div>'
          }
        </div>
        ${logs.length > limit ? `<div class="btn-row"><a class="btn-sub" href="#/admin/role-logs?${more}">さらに表示（残り ${logs.length - limit} 件）</a></div>` : ''}`
    },
  })
  App.action('submit:role-log-filter', (f) => {
    const q = f.q.value.trim()
    App.go(`#/admin/role-logs${q ? `?q=${encodeURIComponent(q)}` : ''}`)
  })
})(window)
