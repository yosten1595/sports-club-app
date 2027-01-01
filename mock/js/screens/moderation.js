/*
 * トークの管理（事務局。6 つ目の 3 回目の PR）
 *   SCR-56 グループの管理（/admin/groups・/admin/groups/:id）・SCR-57 通報の一覧（/admin/reports）
 *   SCR-58 通報の詳細（/admin/reports/:id）・SCR-60 送れなかった通知（/admin/notification-failures）
 * 事務局のほかのロールが URL を開くと 404（画面設計書 1.3）。
 * 決まり：message.md 5.13、report.md 5 章・6 章、notification.md 5.7・6 章、画面設計書 SCR-56〜58・60
 * グループの管理では、メッセージを出さない。事務局がメッセージを読めるのは、通報の前後の範囲だけ。
 */
;(function (root) {
  'use strict'

  const { esc, md, ymd, hm, mdhm, sameDay } = root.U
  const S = root.Store
  const UI = root.UI
  const App = root.App
  const F = root.Forms

  const office = (u) => S.isOffice(u)
  const ERR = {
    NOT_FOUND: '見つかりません。読み込み直してください',
    FORBIDDEN: 'この操作はできません',
    CONFLICT: 'ほかの人が先に変更しました。読み込み直してください',
    ALREADY_RETRACTED: 'このメッセージは取り消されています',
    CANNOT_HIDE: 'お知らせは非表示にできません',
    CONVERSATION_DELETED: 'このグループは削除されています',
    NOT_A_GROUP: '個別メッセージでは使えません',
    NOT_A_MEMBER: 'この方はもうグループのメンバーではありません',
    NOT_FAILED: 'この通知は、もう対応されています',
  }
  const errText = (res) => ERR[res.error] || 'できませんでした'
  const formActions = (label) =>
    `<div class="form-actions"><button type="button" class="btn-sub" data-modal="close">キャンセル</button><button class="btn-main" type="submit">${esc(label)}</button></div>`
  /** 確認ダイアログ：run() の結果がエラーなら中に出して閉じない。できたら done(res) のあとに描き直す */
  function confirmRun(o) {
    UI.dialog({
      title: o.title,
      body: o.body,
      ok: o.ok,
      danger: o.danger,
      onOk: (_, fail) => {
        const res = o.run()
        if (res.error) {
          fail(errText(res))
          return false
        }
        o.done(res)
      },
    })
  }

  // =====================================================================
  // SCR-56 グループの管理
  // =====================================================================
  App.route('/admin/groups', {
    title: 'グループ',
    allow: office,
    back: true,
    actions: () => '<button class="btn-main btn-small" data-action="grp-new">＋ グループ</button>',
    render: () => {
      const rows = S.groups()
        .map(
          (c) => `
          <a class="card card-link grp-row" href="#/admin/groups/${c.id}">
            <b>${esc(c.name)}</b>
            <span class="muted small">${S.members(c).length} 人・${ymd(c.created_at)} に作成</span>
          </a>`,
        )
        .join('')
      return `
        ${rows || '<div class="empty-line">グループはありません。「＋ グループ」から作れます</div>'}
        <p class="muted small">ここではメッセージは見られません。内容を見たいときは、自分をメンバーに追加します（入った後のメッセージだけ見られます）。</p>`
    },
  })

  App.route('/admin/groups/:id', {
    title: 'グループの管理',
    allow: office,
    back: true,
    render: (ctx) => {
      const c = S.group(Number(ctx.params.id))
      if (!c) return null // 削除したグループ・個別メッセージも 404
      const list = S.members(c)
      const rows = list
        .map(
          (p) => `
          <div class="grp-member">
            <div><b>${esc(p.name)}</b>${p.id === ctx.user.id ? '<span class="muted small">（自分）</span>' : ''}
              <div class="muted small">${S.canTalk(p) ? esc(S.fullRole(p)) : '（今はトークを使えません）'}</div></div>
            <button class="btn-sub btn-small" data-action="grp-remove" data-id="${c.id}" data-user="${p.id}" aria-label="${esc(p.name)}さんを外す">外す</button>
          </div>`,
        )
        .join('')
      return `
        <div class="card pad">
          <div class="card-title">${esc(c.name)}</div>
          <div class="muted small">${list.length} 人・${ymd(c.created_at)} に${esc(S.officeName(c.created_by))}さんが作成</div>
          <div class="btn-row">
            <button class="btn-sub" data-action="grp-rename" data-id="${c.id}">名前を変える</button>
            <button class="btn-sub danger" data-action="grp-delete" data-id="${c.id}">削除</button>
          </div>
        </div>
        <section class="section">
          <div class="section-head"><h2 class="section-title">メンバー（${list.length} 人）</h2><button class="btn-main btn-inline" data-action="grp-add" data-id="${c.id}">＋ メンバーを追加</button></div>
          <div class="card pad">${rows || '<div class="muted small">メンバーはいません</div>'}</div>
          <p class="muted small">追加・外す・名前の変更は、グループの中にお知らせとして出ます。後から入った人は、入った後のメッセージだけ見られます。</p>
        </section>`
    },
  })

  // ---- メンバーを選ぶ欄（名前で探す・部門とロールでまとめて）。選んだ人は下に並び、✕ で外せる ----
  /** locked：もうメンバーの人（印を付けて選べなくする） */
  function memberPicker(chosen, locked) {
    return `
      <div class="field grp-picker" data-locked="${locked.join(',')}" data-chosen="${chosen.join(',')}">
        <span class="field-label">メンバー</span>
        <input type="search" data-live="grp-pick" placeholder="🔍 名前・ふりがなで探す" autocomplete="off" aria-label="メンバーを名前で探す">
        <div class="pick-list"></div>
        <div class="grp-bulk">
          <select name="bulk" aria-label="部門とロールでまとめて選ぶ">
            <option value="">部門とロールでまとめて選ぶ…</option>
            ${S.bulkOptions()
              .map((o) => `<option value="${o.value}">${esc(o.label)}</option>`)
              .join('')}
          </select>
          <button type="button" class="btn-sub" data-action="grp-bulk">まとめて入れる</button>
        </div>
        ${F.err('members')}
        <div class="grp-chosen" aria-live="polite"></div>
      </div>`
  }
  const idsOf = (box, key) => (box.dataset[key] ? box.dataset[key].split(',').map(Number) : [])
  /** 候補と、選んだ人の並びを描き直す */
  function paintPicker(box) {
    const chosen = idsOf(box, 'chosen')
    const locked = idsOf(box, 'locked')
    const q = box.querySelector('[data-live="grp-pick"]').value
    const { users, hasMore } = S.groupCandidates(q)
    box.querySelector('.pick-list').innerHTML = !S.normalizeKana(q)
      ? ''
      : users.length
        ? users
            .map((p) => {
              const mark = locked.includes(p.id)
                ? 'メンバー'
                : chosen.includes(p.id)
                  ? '選択済み'
                  : ''
              return `<button type="button" class="pick-item" data-action="grp-pick" data-user="${p.id}" ${mark ? 'disabled' : ''}><b>${esc(p.name)}</b> <span class="muted small">${esc(S.shortRole(p))}${mark ? `（${mark}）` : ''}</span></button>`
            })
            .join('') +
          (hasMore ? '<div class="muted small">さらに文字を入れて絞り込んでください</div>' : '')
        : '<div class="muted small">見つかりません（子どもと、部門なしの会員は選べません）</div>'
    box.querySelector('.grp-chosen').innerHTML = `
      <div class="muted small">選んだ人（${chosen.length} 人）</div>
      <div class="grp-chips">${chosen
        .map((id) => {
          const p = S.user(id)
          return `<span class="grp-chip">${esc(p.name)}<button type="button" data-action="grp-unpick" data-user="${id}" aria-label="${esc(p.name)}さんを選ばない">✕</button></span>`
        })
        .join('')}</div>`
  }
  function setChosen(box, ids) {
    box.dataset.chosen = [...new Set(ids)].join(',')
    document.getElementById('modal').dataset.dirty = '1' // 閉じるときに確かめる
    paintPicker(box)
  }
  document.addEventListener('input', (e) => {
    if (e.target.matches('[data-live="grp-pick"]')) paintPicker(e.target.closest('.grp-picker'))
  })
  // 名前を探している途中の Enter で、フォームを送らない（作りかけのまま作らないように）
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('[data-live="grp-pick"]')) e.preventDefault()
  })
  App.action('grp-pick', (el) => {
    const box = el.closest('.grp-picker')
    const input = box.querySelector('[data-live="grp-pick"]')
    input.value = ''
    setChosen(box, [...idsOf(box, 'chosen'), Number(el.dataset.user)])
    input.focus()
  })
  App.action('grp-unpick', (el) => {
    const box = el.closest('.grp-picker')
    setChosen(
      box,
      idsOf(box, 'chosen').filter((id) => id !== Number(el.dataset.user)),
    )
  })
  App.action('grp-bulk', (el) => {
    const box = el.closest('.grp-picker')
    const select = box.querySelector('[name="bulk"]')
    if (!select.value) return UI.toast('部門とロールを選んでください')
    const before = idsOf(box, 'chosen')
    const locked = idsOf(box, 'locked')
    const add = S.bulkPeople(select.value)
      .map((p) => p.id)
      .filter((id) => !locked.includes(id) && !before.includes(id))
    select.value = ''
    setChosen(box, [...before, ...add])
    UI.toast(add.length ? `${add.length} 人を入れました` : '新しく入れる人はいません')
  })
  const openPicker = (m) => paintPicker(m.querySelector('.grp-picker'))
  /** 通知の宛先の出し方（プロトタイプではメール・Web Push は届かない） */
  const notifiedText = (people) =>
    people.length ? `${people.length} 人に「入りました」と通知しました` : 'だれにも通知していません'

  const nameField = (value) =>
    `<label class="field">グループの名前<input name="name" maxlength="60" value="${esc(value)}" placeholder="例：2027 年度 役員会" autocomplete="off">${F.err('name')}<span class="muted small">30 文字まで</span></label>`

  App.action('grp-new', () => {
    UI.modal({
      title: 'グループを作る',
      body: `<form class="form" data-form="grp-new" novalidate>
        ${nameField('')}
        ${memberPicker([S.currentUser().id], [])}
        <p class="muted small">はじめは自分が入っています（外せます）。作ると、自分を除くメンバーに通知します。</p>
        ${formActions('作る')}</form>`,
      after: openPicker,
    })
  })
  App.action('submit:grp-new', (f) => {
    const res = S.createGroup(S.currentUser(), {
      name: f.name.value,
      memberIds: idsOf(f.querySelector('.grp-picker'), 'chosen'),
    })
    if (res.fields) return F.showErrors(f, res.fields)
    if (res.error) return UI.toast(errText(res))
    UI.closeModal()
    UI.toast(`「${res.group.name}」を作りました。${notifiedText(res.notified)}`)
    App.go(`#/admin/groups/${res.group.id}`)
  })

  /** ボタンの data-id のグループ。もう削除されていれば、知らせて一覧に戻る */
  function groupOf(el) {
    const c = S.group(Number(el.dataset.id))
    if (!c) {
      UI.closeModal()
      UI.toast('このグループは削除されています')
      App.go('#/admin/groups')
    }
    return c
  }
  App.action('grp-add', (el) => {
    const c = groupOf(el)
    if (!c) return
    UI.modal({
      title: `「${c.name}」にメンバーを追加`,
      body: `<form class="form" data-form="grp-add" data-id="${c.id}" novalidate>
        ${memberPicker(
          [],
          S.members(c).map((p) => p.id),
        )}
        <p class="muted small">追加した人は、入った後のメッセージだけ見られます。</p>
        ${formActions('追加する')}</form>`,
      after: openPicker,
    })
  })
  App.action('submit:grp-add', (f) => {
    const c = groupOf(f)
    if (!c) return
    const res = S.addGroupMembers(
      S.currentUser(),
      c,
      idsOf(f.querySelector('.grp-picker'), 'chosen'),
    )
    if (res.fields) return F.showErrors(f, res.fields)
    if (res.error) return UI.toast(errText(res))
    UI.closeModal()
    UI.toast(`${res.added.length} 人を追加しました。${notifiedText(res.notified)}`)
    App.render()
  })
  App.action('grp-rename', (el) => {
    const c = groupOf(el)
    if (!c) return
    UI.modal({
      title: 'グループの名前を変える',
      body: `<form class="form" data-form="grp-rename" data-id="${c.id}" data-updated="${c.updated_at}" novalidate>
        ${nameField(c.name)}${formActions('保存')}</form>`,
    })
  })
  App.action('submit:grp-rename', (f) => {
    const c = groupOf(f)
    if (!c) return
    const res = S.renameGroup(S.currentUser(), c, {
      name: f.name.value,
      updatedAt: f.dataset.updated,
    })
    if (res.fields) return F.showErrors(f, res.fields)
    if (res.error) return F.showErrors(f, { name: errText(res) })
    UI.closeModal()
    if (res.renamed) UI.toast('名前を変えました')
    App.render()
  })
  App.action('grp-remove', (el) => {
    const c = groupOf(el)
    if (!c) return
    const p = S.user(Number(el.dataset.user))
    confirmRun({
      title: 'グループから外しますか？',
      body: `<p>${esc(p.name)}さんをグループから外します。このグループを見られなくなります。</p><p class="muted small">グループには「${esc(p.name)}さんがグループから外れました」と出ます。本人には通知しません。</p>`,
      ok: '外す',
      danger: true,
      run: () => S.removeGroupMember(S.currentUser(), c, p),
      done: () => {
        UI.toast(`${p.name}さんを外しました`)
        App.render()
      },
    })
  })
  App.action('grp-delete', (el) => {
    const c = groupOf(el)
    if (!c) return
    confirmRun({
      title: `「${c.name}」を削除しますか？`,
      body: '<p>グループを削除します。メンバーも見られなくなります。元に戻せません。</p>',
      ok: '削除する',
      danger: true,
      run: () => S.deleteGroup(S.currentUser(), c),
      done: () => {
        UI.toast(`「${c.name}」を削除しました`)
        App.go('#/admin/groups')
      },
    })
  })

  // =====================================================================
  // SCR-57 通報の一覧
  // =====================================================================
  const STATUS_BADGE = { OPEN: 'badge-orange', IN_PROGRESS: 'badge-blue', RESOLVED: 'badge-gray' }
  const statusBadge = (s) =>
    `<span class="badge ${STATUS_BADGE[s]}">${esc(S.REPORT_STATUS[s])}</span>`
  // 最初は「未対応」。すべては ?status=all
  const REPORT_TABS = [...Object.entries(S.REPORT_STATUS), ['all', 'すべて']]
  App.route('/admin/reports', {
    title: '通報',
    allow: office,
    back: true,
    render: (ctx) => {
      const now = REPORT_TABS.some(([v]) => v === ctx.query.status) ? ctx.query.status : 'OPEN'
      const rows = S.reports(ctx.user, now === 'all' ? '' : now)
        .map((r) => {
          const c = S.reportConversation(r)
          const others = S.sameMessageReports(r).length - 1
          // 通報した人・ひとこと・本文は出さない（一覧を開いただけで、内容が目に入らないように）
          return `
            <a class="card card-link rep-row" href="#/admin/reports/${r.id}">
              <div>${statusBadge(r.status)} <b>#${r.id} ${esc(S.REPORT_REASONS[r.reason])}</b>${others ? ` <span class="muted small">同じメッセージへの通報がほか ${others} 件</span>` : ''}</div>
              <div class="small">${c.type === 'GROUP' ? `👥 ${esc(c.name)}` : '👤 個別メッセージ'}・通報された人：${esc(S.officeName(S.reportedMessage(r).sender_id))}</div>
              <div class="muted small">${mdhm(r.created_at)}</div>
            </a>`
        })
        .join('')
      return `
        <div class="chip-filter">
          ${REPORT_TABS.map(([v, l]) => `<a class="${v === now ? 'on' : ''}" href="#/admin/reports${v === 'OPEN' ? '' : `?status=${v}`}">${esc(l)}</a>`).join('')}
        </div>
        ${rows || '<div class="empty-line">当てはまる通報はありません</div>'}`
    },
  })

  // =====================================================================
  // SCR-58 通報の詳細
  // =====================================================================
  App.route('/admin/reports/:id', {
    title: '通報の詳細',
    allow: office,
    back: true,
    render: (ctx) => {
      const r = S.reportOf(ctx.user, Number(ctx.params.id))
      // ない通報と、自分のメッセージへの通報を、同じ表示にする（通報されたことを知らせないため）
      if (!r)
        return '<div class="empty"><div class="empty-big">404</div><p>この通報は開けません。</p><p><a href="#/admin/reports">通報の一覧へ</a></p></div>'
      const c = S.reportConversation(r)
      const group = c.type === 'GROUP'
      const context = S.reportContext(r)
      const others = S.sameMessageReports(r)
      const place = group
        ? `グループ「${esc(c.name)}」${c.deleted_at ? '（削除済み）' : ''}`
        : `個別メッセージ（${S.db()
            .conversation_members.filter((x) => x.conversation_id === c.id)
            .map((x) => esc(S.officeName(x.user_id)))
            .join(' ⇔ ')}）`
      const sender = S.reportedMessage(r).sender_id
      return `
        <div class="card pad">
          <div class="rep-head"><b class="card-title">通報 #${r.id}</b>
            <label class="rep-status">状態 <select data-action="rep-status" data-id="${r.id}" data-updated="${r.updated_at}">
              ${Object.entries(S.REPORT_STATUS)
                .map(
                  ([v, l]) =>
                    `<option value="${v}" ${v === r.status ? 'selected' : ''}>${esc(l)}</option>`,
                )
                .join('')}</select></label></div>
          <div class="kv"><span>通報した人</span><span>${esc(S.officeName(r.reporter_id))} <span class="muted small">（事務局にだけ表示）</span></span></div>
          <div class="kv"><span>理由</span><span>${esc(S.REPORT_REASONS[r.reason])}${r.comment ? `<div class="rep-comment">「${esc(r.comment)}」</div>` : ''}</span></div>
          <div class="kv"><span>場所</span><span>${place}</span></div>
          <div class="kv"><span>通報された人</span><span>${esc(S.officeName(sender))}</span></div>
          <div class="kv"><span>通報した日時</span><span>${md(r.created_at)} ${hm(r.created_at)}</span></div>
          ${
            others.length > 1
              ? `<div class="kv"><span>ほかの通報</span><span>このメッセージへの通報 ${others.length} 件（${others
                  .map((x) =>
                    x.id === r.id ? `#${x.id}` : `<a href="#/admin/reports/${x.id}">#${x.id}</a>`,
                  )
                  .join('・')}）</span></div>`
              : ''
          }
        </div>
        <section class="section">
          <h2 class="section-title">前後のメッセージ（前後 5 件）</h2>
          <div class="rep-thread ${group ? 'is-group' : ''}">${threadHtml(ctx.user, r, context)}</div>
          <p class="muted small">見られるのは、ここまでです。通報した人が見られないメッセージは出ません。</p>
        </section>
        <section class="section">
          <h2 class="section-title">対応</h2>
          <div class="card pad">
            ${actionButtons(ctx.user, r, context)}
            <form class="form" data-form="rep-note" data-id="${r.id}" novalidate>
              <label class="field">メモ<textarea name="note" rows="2" placeholder="例：本人に電話で注意した"></textarea>${F.err('note')}</label>
              <div class="btn-row"><button class="btn-main btn-inline" type="submit">記録する</button></div>
              <span class="muted small">500 文字まで。記録したメモは、直したり消したりできません。</span>
            </form>
          </div>
        </section>
        <section class="section">
          <h2 class="section-title">対応の記録</h2>
          ${actionLog(r, context)}
        </section>`
    },
  })

  /** 前後の範囲。トークと同じ部品で、全部を左に並べ、名前を毎回出す（事務局は参加者ではないため） */
  function threadHtml(u, r, context) {
    let prev = null
    return context
      .map((m) => {
        const date =
          !prev || !sameDay(prev.created_at, m.created_at)
            ? `<div class="talk-date"><span>${esc(md(m.created_at))}</span></div>`
            : ''
        prev = m
        if (m.notice)
          return `${date}<div class="talk-notice">${esc(m.body)}<span class="muted">・${esc(hm(m.created_at))}</span></div>`
        const inner = m.readable
          ? `${m.images.length ? `<div class="photos">${m.images.map((i) => UI.photoButton(i.label, i.id + 200)).join('')}</div>` : ''}${m.body ? `<div class="msg-text">${esc(m.body)}</div>` : ''}`
          : '<span class="msg-gone">メッセージを取り消しました</span>'
        const marks = [
          m.isReported ? '<b class="rep-mark">▲ 通報されたメッセージ</b>' : '',
          m.hidden
            ? `<span class="rep-state">非表示（${esc(S.officeName(m.hidden.by))}・${mdhm(m.hidden.at)}）</span>`
            : '',
          m.retracted && m.retracted.afterReport
            ? `<span class="rep-state">通報の後に取り消し（${mdhm(m.retracted.at)}）</span>`
            : '',
        ].join('')
        const menu = S.hideBlock(u, r, m.id)
          ? ''
          : `<div class="msg-menu-wrap"><button type="button" class="msg-menu-btn" data-action="talk-msg-menu" aria-haspopup="true" aria-expanded="false" aria-label="メッセージのメニュー">︙</button><div class="msg-menu" hidden>${hideButton(r, m, '')}</div></div>`
        return `${date}
          <div class="msg theirs ${m.isReported ? 'reported' : ''}" data-msg="${m.id}">
            <div class="msg-name">${esc(S.officeName(m.sender_id))}</div>
            <div class="msg-row">
              <div class="msg-bubble ${m.readable ? '' : 'gone'}">${inner}</div>
              <div class="msg-meta"><span class="msg-time">${esc(hm(m.created_at))}</span></div>
              ${menu}
            </div>
            ${marks ? `<div class="rep-marks">${marks}</div>` : ''}
          </div>`
      })
      .join('')
  }
  /** 「非表示にする」「非表示を戻す」。[︙] の中と、下の大きいボタンで同じものを使う */
  const hideButton = (r, m, cls, what = '') =>
    `<button type="button" class="${cls}" data-action="rep-hide" data-id="${r.id}" data-msg="${m.id}" data-hide="${m.hidden ? '' : '1'}">${what}${m.hidden ? '非表示を戻す' : '非表示にする'}</button>`

  function actionButtons(u, r, context) {
    const m = context.find((x) => x.isReported)
    const hideBlock = S.hideBlock(u, r, m.id)
    const removeBlock = S.removeReportedBlock(u, r)
    if (hideBlock === 'CONVERSATION_DELETED')
      return '<p class="muted small">このグループは削除されています。だれも見られないので、非表示・グループから外すはできません。</p>'
    const notes = []
    if (hideBlock) notes.push('送った人が取り消したので、非表示にする必要はありません。')
    if (removeBlock === 'NOT_A_MEMBER') notes.push(`${ERR.NOT_A_MEMBER}。`)
    return `
      <div class="btn-row">
        ${hideBlock ? '' : hideButton(r, m, m.hidden ? 'btn-sub' : 'btn-sub danger', m.hidden ? 'メッセージの' : 'メッセージを')}
        ${removeBlock ? '' : `<button type="button" class="btn-sub danger" data-action="rep-remove" data-id="${r.id}">送った人をグループから外す</button>`}
      </div>
      ${notes.map((x) => `<p class="muted small">${esc(x)}</p>`).join('')}`
  }

  /** どのメッセージか：「通報されたメッセージ」「通報されたメッセージの 2 件後」 */
  function whichMessage(context, id) {
    const m = context.find((x) => x.id === id)
    if (!m || m.offset === 0) return '通報されたメッセージ'
    return `通報されたメッセージの ${Math.abs(m.offset)} 件${m.offset < 0 ? '前' : '後'}`
  }
  function actionLog(r, context) {
    const text = (a) => {
      if (a.action === 'STATUS_CHANGE') return `状態を${S.REPORT_STATUS[a.to_status]}に変更`
      if (a.action === 'HIDE_MESSAGE') return `${whichMessage(context, a.message_id)}を非表示`
      if (a.action === 'UNHIDE_MESSAGE')
        return `${whichMessage(context, a.message_id)}の非表示を戻す`
      if (a.action === 'REMOVE_MEMBER') return '送った人をグループから外す'
      return `メモ：${a.note}`
    }
    const rows = S.reportActions(r)
      .map(
        (a) =>
          `<div class="log-row"><div class="log-when">${mdhm(a.created_at)} ${esc(S.officeName(a.actor_id))}</div><div class="log-main rep-note">${esc(text(a))}</div></div>`,
      )
      .join('')
    return rows || '<div class="empty-line">まだ記録はありません</div>'
  }

  const reportFrom = (el) => S.reportOf(S.currentUser(), Number(el.dataset.id))
  App.action('rep-status', (el) => {
    const r = reportFrom(el)
    if (!r) return App.render()
    const res = S.setReportStatus(S.currentUser(), r, el.value, el.dataset.updated)
    UI.toast(
      res.error
        ? errText(res)
        : `状態を「${S.REPORT_STATUS[r.status]}」にしました${res.notified ? '。通報した人に、対応が終わったことを通知しました' : ''}`,
    )
    App.render()
  })
  App.action('rep-hide', (el) => {
    const r = reportFrom(el)
    if (!r) return App.render()
    const id = Number(el.dataset.msg)
    const hide = !!el.dataset.hide
    const menu = el.closest('.msg-menu')
    if (menu) menu.hidden = true
    confirmRun({
      title: hide ? 'メッセージを非表示にしますか？' : '非表示を戻しますか？',
      body: hide
        ? '<p>このメッセージを、トークの参加者に見えなくします。写真も見えなくなります。トークには「このメッセージは事務局により非表示になりました」と出ます。</p><p class="muted small">あとで元に戻せます。</p>'
        : '<p>このメッセージを、トークの参加者にまた見えるようにします。写真も見えるようになります。</p>',
      ok: hide ? '非表示にする' : '戻す',
      danger: hide,
      run: () => S.setHidden(S.currentUser(), r, id, hide),
      done: () => {
        UI.toast(hide ? '非表示にしました' : '非表示を戻しました')
        App.render()
      },
    })
  })
  App.action('rep-remove', (el) => {
    const r = reportFrom(el)
    if (!r) return App.render()
    const c = S.reportConversation(r)
    const name = S.user(S.reportedMessage(r).sender_id).name
    confirmRun({
      title: 'グループから外しますか？',
      body: `<p>${esc(name)}さんを『${esc(c.name)}』から外します。グループには『${esc(name)}さんがグループから外れました』と出ます。通報のことは書かれません。</p>`,
      ok: '外す',
      danger: true,
      run: () => S.removeReported(S.currentUser(), r),
      done: () => {
        UI.toast(`${name}さんをグループから外しました`)
        App.render()
      },
    })
  })
  App.action('submit:rep-note', (f) => {
    const r = reportFrom(f)
    if (!r) return App.render()
    const res = S.addReportNote(S.currentUser(), r, f.note.value)
    if (res.fields) return F.showErrors(f, res.fields)
    UI.toast(res.error ? errText(res) : 'メモを記録しました')
    App.render()
  })

  // =====================================================================
  // SCR-60 送れなかった通知
  // =====================================================================
  App.route('/admin/notification-failures', {
    title: '送れなかった通知',
    allow: office,
    back: true,
    render: (ctx) => {
      const rows = S.notificationFailures(ctx.user)
        .map((d) => {
          const t = S.NOTIFICATION_TYPES[d.type]
          return `
            <div class="card pad nf-row">
              <div><b>${esc(S.officeName(d.user.id))}</b> <span class="muted small">${t.icon} ${esc(t.label)}・${esc(S.DELIVERY_CHANNELS[d.channel])}</span></div>
              ${d.title ? `<div>${esc(d.title)}</div>` : '<div class="muted small">（メッセージの通知の題名は、事務局にも出しません）</div>'}
              <div class="warn-text small">${esc(S.FAILURE_REASONS[d.reason])}</div>
              <div class="muted small">最後に送った日時：${mdhm(d.last_attempt_at)}</div>
              <div class="btn-row">
                <button class="btn-sub btn-small" data-action="nf-retry" data-id="${d.id}">送り直す</button>
                <button class="btn-sub btn-small" data-action="nf-resolve" data-id="${d.id}">対応済みにする</button>
              </div>
            </div>`
        })
        .join('')
      return `
        ${rows || '<div class="empty-line">送れなかった通知はありません</div>'}
        <p class="muted small">自動で送り直しても送れなかったメール・Web Push です。本人のベルの一覧には、どれも出ています。宛先の間違いは、本人に直してもらったあとに送り直すか、「対応済みにする」で一覧から外します。</p>
        <p class="muted small">（デモ）「送り直す」を押すと、一時的な失敗は送れたことにし、メールの宛先の間違いはまた失敗します。</p>`
    },
  })
  App.action('nf-retry', (el) => {
    const res = S.retryFailure(S.currentUser(), Number(el.dataset.id))
    UI.toast(
      res.error
        ? errText(res)
        : {
            SENT: '送り直しました',
            SKIPPED: '宛先の人がクラブをやめているため、送りませんでした',
            FAILED: 'また送れませんでした。宛先を確かめてください',
          }[res.status],
    )
    App.render()
  })
  App.action('nf-resolve', (el) => {
    const res = S.resolveFailure(S.currentUser(), Number(el.dataset.id))
    UI.toast(res.error ? errText(res) : '対応済みにして、一覧から外しました')
    App.render()
  })
})(window)
