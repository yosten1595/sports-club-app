/*
 * SCR-14 連絡先（/contacts）と SCR-15 名簿（/roster。指導者）
 * 決まり：calendar-contacts.md 5.9（連絡先）、organization.md 5.7（名簿）
 */
;(function (root) {
  'use strict'

  const { esc } = root.U
  const S = root.Store
  const UI = root.UI
  const App = root.App

  const phoneRow = (label, phone, sub) =>
    phone
      ? `<a class="contact-row" href="${S.telHref(phone)}"><span class="contact-name">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="contact-tel">📞 ${esc(S.formatPhone(phone))}</span></a>`
      : `<div class="contact-row off"><span class="contact-name">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="muted">（番号は非公開）</span></div>`

  function contacts(ctx) {
    const club = S.db().club_settings
    const parts = []
    parts.push(
      section(
        'クラブの代表番号（事務局）',
        club.representative_phone
          ? phoneRow(club.name, club.representative_phone)
          : `<div class="contact-row off">${esc(club.name)}<span class="muted">（登録されていません）</span></div>`,
      ),
    )
    // 載せた事務局だけ（いなければ欄ごと出さない）
    const office = S.officeContacts()
    if (office.length)
      parts.push(section('事務局', office.map((u) => phoneRow(u.name, u.phone)).join('')))

    // 部門：範囲で選んだ部門（「すべて」なら自分の部門全部。事務局は全部門）
    const ids = S.scopeDeptIds(ctx.user, ctx.scope).filter((d) => d != null)
    for (const deptId of ids) {
      const d = S.department(deptId)
      const coaches = S.deptPeople(deptId, 'COACH')
      parts.push(`
        <section class="section">
          <h2 class="section-title">${UI.scopeBadge(deptId)} ${esc(d.name)}</h2>
          <div class="contact-sub">部門の代表番号</div>
          ${d.representative_phone ? phoneRow(d.name, d.representative_phone) : `<div class="contact-row off">${esc(d.name)}<span class="muted">（登録されていません）</span></div>`}
          <div class="contact-sub">指導者</div>
          ${coaches.map((c) => phoneRow(c.name, c.phone_public ? c.phone : null)).join('') || '<div class="muted">指導者はいません</div>'}
        </section>`)
    }
    if (!S.showsScope(ctx.user)) {
      parts.push(
        '<p class="muted small">部門に所属していないので、クラブと事務局の番号だけを出しています。</p>',
      )
    }
    return parts.join('')
  }

  function section(title, body) {
    return `<section class="section"><h2 class="section-title">${esc(title)}</h2>${body}</section>`
  }

  App.route('/contacts', { title: '連絡先', scope: true, render: contacts })

  // ---- SCR-15 名簿 ----
  function roster(ctx) {
    const u = ctx.user
    const mine = [...S.deptRoles(u)].filter(([, roles]) => roles.has('COACH')).map(([id]) => id)
    if (!mine.length) return null
    const deptId = mine.includes(Number(ctx.query.dept)) ? Number(ctx.query.dept) : mine[0]
    const kids = (g) =>
      S.children(g)
        .filter((c) => S.hasRole(c, 'STUDENT', deptId))
        .map((c) => c.name)
    const guardians = (st) =>
      S.guardians(st)
        .filter((g) => S.hasRole(g, 'GUARDIAN', deptId))
        .map((g) => g.name)
    const group = (title, list, sub) => `
      <section class="section">
        <h2 class="section-title">${title}（${list.length}）</h2>
        <div class="roster-list">${list
          .map((p) => {
            const s = sub(p)
            return `<div class="roster-row" data-name="${esc(`${p.name}${p.name_kana}`)}"><b>${esc(p.name)}</b> <span class="muted small">${esc(p.name_kana)}</span>${s ? `<div class="muted small">${esc(s)}</div>` : ''}</div>`
          })
          .join('')}</div>
      </section>`
    return `
      ${
        mine.length > 1
          ? `<label class="field">部門<select data-action="roster-dept">${mine.map((id) => `<option value="${id}" ${id === deptId ? 'selected' : ''}>${esc(S.department(id).name)}</option>`).join('')}</select></label>`
          : `<p>${UI.scopeBadge(deptId)} ${esc(S.department(deptId).name)}</p>`
      }
      <input type="search" class="roster-filter" data-live="roster" placeholder="🔍 名前で絞り込む" aria-label="名前で絞り込む">
      ${group('指導者', S.deptPeople(deptId, 'COACH'), () => '')}
      ${group('保護者', S.deptPeople(deptId, 'GUARDIAN'), (g) => `子：${kids(g).join('・')}`)}
      ${group('生徒', S.deptPeople(deptId, 'STUDENT'), (st) => (guardians(st).length ? `保護者：${guardians(st).join('・')}` : '（保護者なし）'))}
      <p class="muted small">電話番号・メールアドレス・ログイン ID は出しません。</p>`
  }

  App.route('/roster', {
    title: '名簿',
    back: true,
    allow: (u) => S.hasRole(u, 'COACH'),
    render: roster,
  })
  App.action('roster-dept', (el) => App.go(`#/roster?dept=${el.value}`))
  document.addEventListener('input', (e) => {
    if (!e.target.matches('[data-live="roster"]')) return
    const q = e.target.value.trim()
    document.querySelectorAll('.roster-row').forEach((row) => {
      row.style.display = !q || row.dataset.name.includes(q) ? '' : 'none'
    })
  })
})(window)
