/*
 * SCR-23 質問・Q&A（/qa）・SCR-24 質問・問い合わせの詳細と回答（/questions/:id）と、
 * 質問する・問い合わせる（SCR-23 の「指導者に質問する」「事務局に問い合わせる」から、モーダルで開く）・
 * SCR-25 Q&A の作成・編集（SCR-23 の「＋ Q&A」・SCR-24 の「Q&A に載せる」・Q&A の「編集」から、モーダルで開く）
 * 決まり：qa.md 5 章・6 章、画面設計書 SCR-23〜25
 */
;(function (root) {
  'use strict'

  const { esc, icon, mdhm, md, relDay } = root.U
  const S = root.Store
  const UI = root.UI
  const App = root.App

  const section = (title, body, cls = '') =>
    `<section class="section ${cls}"><h2 class="section-title">${esc(title)}</h2>${body}</section>`
  /** 範囲の印：部門の質問は部門名、問い合わせは「事務局」 */
  const qScopeBadge = (deptId) =>
    deptId == null ? '<span class="badge badge-office">事務局</span>' : UI.scopeBadge(deptId)
  const stateBadge = (q) => {
    const st = S.stateOf(q)
    return `<span class="badge badge-q-${st}">${esc(S.STATE_LABELS[st])}</span>`
  }
  /** 名前。やめた人も名前を出し、横に「（退会した人）」の印を付ける（qa.md 5.3） */
  const userName = (id) => {
    const p = S.user(id)
    return p ? p.name : '（退会した人）'
  }
  /** 通知した人の出し方（プロトタイプでは届かない）：「鈴木 一郎さん」「鈴木 一郎さんほか 2 人」 */
  function notifiedText(list) {
    const people = list.filter(Boolean)
    if (!people.length) return '通知はしません'
    const head = `${people[0].name}さん${people.length > 1 ? `ほか ${people.length - 1} 人` : ''}`
    return `${head}に通知します（プロトタイプでは届きません）`
  }
  const ERRORS = {
    QUESTION_CLOSED: 'この質問は終わっています',
    ALREADY_ANSWERED: '回答があったため、直せません',
    NOT_ANSWERED: 'まだ回答がないため、解決にできません。答えてもらう前なら取り下げられます',
    ASKER_LEFT: '質問した人は部門を抜けたため、書き込めません',
    DEPARTMENT_CLOSED: 'この部門は閉鎖されています',
    FORBIDDEN: 'この操作はできません',
    NOT_FOUND: '見つかりませんでした',
  }

  // ---- SCR-23 質問・Q&A ----
  /**
   * ロールごとのタブ（qa.md 5.9・画面設計書 3 章）。最初に開くのは左のタブ。
   * 答える側（指導者・事務局）は受付を先に、保護者・会員は Q&A を先に（同じ質問を減らすため）
   */
  function tabsFor(u) {
    const n = S.waitingCounts(u)
    const tabs = []
    if (S.canUseInbox(u)) tabs.push(['inbox', `質問受付${n.inbox ? ` (${n.inbox})` : ''}`])
    if (S.isOffice(u)) tabs.push(['office', `問い合わせ受付${n.office ? ` (${n.office})` : ''}`])
    tabs.push(['faq', S.showsScope(u) ? 'Q&A' : '全体の Q&A'])
    if (!S.isOffice(u))
      tabs.push(['mine', S.askableDepts(u).length ? '自分の質問' : '自分の問い合わせ'])
    return tabs
  }

  /** 閉鎖した部門の記録：質問か Q&A を、読むだけの形で出す（UC-QA-08） */
  function recordPage(ctx) {
    const tab = ctx.query.tab === 'faq' ? 'faq' : 'inbox'
    const head = UI.recordHead(ctx.record, tab)
    if (tab === 'faq') return head + faqTab(ctx)
    const list = S.recordQuestions(ctx.user, ctx.record.id)
    return (
      head +
      (list.map((q) => questionCard(ctx, q, { asker: true })).join('') ||
        '<div class="empty-line">質問はありません</div>')
    )
  }

  function qaPage(ctx) {
    if (ctx.record) return recordPage(ctx)
    const u = ctx.user
    const tabs = tabsFor(u)
    const tab = tabs.some(([id]) => id === ctx.query.tab) ? ctx.query.tab : tabs[0][0]
    const link = (patch) => {
      const x = new URLSearchParams(ctx.query)
      Object.entries(patch).forEach(([k, v]) => (v ? x.set(k, v) : x.delete(k)))
      const qs = x.toString()
      return `#/qa${qs ? `?${qs}` : ''}`
    }
    const parts = []
    parts.push(
      `<div class="qa-tabs" role="tablist">${tabs
        .map(
          ([id, label]) =>
            `<a role="tab" aria-selected="${id === tab}" class="${id === tab ? 'on' : ''}" href="${link({ tab: id, st: '', open: '' })}">${esc(label)}</a>`,
        )
        .join('')}</div>`,
    )
    parts.push(
      `<div class="qa-urgent">急ぎのとき（${S.showsScope(u) ? '今日の練習に遅れる・けがをした' : '今日の行事に遅れる・行事でけがをした'} など）は、電話でご連絡ください <a href="${ctx.menuHref('#/contacts')}">連絡先</a></div>`,
    )
    if (tab === 'faq') parts.push(faqTab(ctx))
    else if (tab === 'mine') parts.push(mineTab(ctx))
    else parts.push(inboxTab(ctx, tab, link))
    return parts.join('')
  }

  /** 質問のカード：状態・範囲・質問した人（受付だけ）・本文の初め・最後の書き込みの日時・数・📷・@自分 */
  function questionCard(ctx, q, opts = {}) {
    const u = ctx.user
    const n = S.posts(q).length
    const left = S.askerLeftLabel(q)
    return `
      <a class="card q-card ${S.stateOf(q) === 'withdrawn' ? 'withdrawn' : ''}" href="#/questions/${q.id}">
        <div class="card-top">
          ${stateBadge(q)}
          ${qScopeBadge(q.department_id)}
          ${S.mentionsMe(u, q) ? '<span class="badge badge-mention">@自分</span>' : ''}
          ${opts.asker ? `<span class="q-asker">${esc(userName(q.asked_by))}${left ? `<span class="muted">${esc(left)}</span>` : ''}</span>` : ''}
        </div>
        <div class="q-summary">${esc(S.summary(q))}</div>
        <div class="card-sub">
          <span>${esc(relDay(q.last_posted_at, ctx.now))}</span>
          <span>書き込み ${n}</span>
          ${S.hasImages(q) ? `<span aria-label="写真あり">${icon('photo')}</span>` : ''}
        </div>
      </a>`
  }

  function askButtons(u) {
    const btns = []
    if (S.askableDepts(u).length)
      btns.push(
        '<button class="btn-main btn-inline" data-action="q-ask" data-kind="dept">指導者に質問する</button>',
      )
    if (S.canInquire(u))
      btns.push(
        '<button class="btn-sub" data-action="q-ask" data-kind="office">事務局に問い合わせる</button>',
      )
    if (!btns.length) return ''
    return `<div class="qa-ask"><div class="muted">見つからないときは</div><div class="btn-row">${btns.join('')}</div></div>`
  }

  // ---- Q&A のタブ ----
  function faqTab(ctx) {
    const u = ctx.user
    const ids = S.scopeDeptIds(u, ctx.scope)
    const open = Number(ctx.query.open)
    const parts = []
    if (!ctx.record && S.editableFaqScopes(u).length) {
      const dept = /^\d+$/.test(ctx.scope) ? ctx.scope : ctx.scope === 'club' ? 'club' : ''
      parts.push(
        `<div class="btn-row"><button class="btn-sub btn-inline" data-action="faq-new" data-dept="${dept}">＋ Q&A</button></div>`,
      )
    }
    let any = false
    for (const deptId of ids) {
      const list = S.faqsIn(u, deptId)
      const editable = S.canEditFaqScope(u, deptId)
      const title = deptId == null ? 'クラブ全体の Q&A' : `${S.department(deptId).name}の Q&A`
      const items = list
        .map((x, i) => {
          const controls = editable
            ? `<div class="faq-controls">
                <button class="btn-sub btn-small" data-action="faq-edit" data-id="${x.id}">編集</button>
                <button class="btn-sub btn-small" data-action="faq-move" data-id="${x.id}" data-dir="up" ${i === 0 ? 'disabled' : ''} aria-label="「${esc(x.question)}」を上へ">↑ 上へ</button>
                <button class="btn-sub btn-small" data-action="faq-move" data-id="${x.id}" data-dir="down" ${i === list.length - 1 ? 'disabled' : ''} aria-label="「${esc(x.question)}」を下へ">↓ 下へ</button>
              </div>`
            : ''
          return `<details class="faq ${x.published ? '' : 'draft'}" ${open === x.id ? 'open' : ''}>
              <summary>${x.published ? '' : '<span class="badge badge-draft">下書き</span> '}${esc(x.question)}</summary>
              <div class="faq-answer">${esc(x.answer)}</div>
              ${controls}
            </details>`
        })
        .join('')
      if (list.length) any = true
      // 「すべて」のときは、見出しの下に範囲ごとに出す（並べ替えは見出しの中で）
      parts.push(
        section(
          title,
          items || '<div class="empty-line">Q&A はまだありません</div>',
          'faq-section',
        ),
      )
    }
    if (!any && ids.length > 1) parts.push('<div class="empty-line">Q&A はまだありません</div>')
    if (!ctx.record) parts.push(askButtons(u))
    return parts.join('')
  }

  // ---- 自分の質問・自分の問い合わせのタブ ----
  function mineTab(ctx) {
    const u = ctx.user
    const list = S.myQuestions(u)
    const empty = S.askableDepts(u).length ? 'まだ質問していません' : 'まだ問い合わせていません'
    return `${list.length ? list.map((q) => questionCard(ctx, q)).join('') : `<div class="empty-line">${empty}</div>`}${askButtons(u)}`
  }

  // ---- 質問受付・問い合わせ受付のタブ ----
  function inboxTab(ctx, tab, link) {
    const u = ctx.user
    const st = ['waiting', 'answered', 'resolved'].includes(ctx.query.st) ? ctx.query.st : 'waiting'
    const scope = ctx.scope === 'club' ? 'all' : ctx.scope
    const get = (s) => (tab === 'office' ? S.officeInbox(u, s) : S.inbox(u, scope, s))
    const labels = { waiting: '未回答', answered: '回答済み', resolved: '解決' }
    const chips = Object.entries(labels)
      .map(
        ([s, l]) =>
          `<a role="tab" class="${s === st ? 'on' : ''}" href="${link({ st: s === 'waiting' ? '' : s })}">${l}${s === 'waiting' ? ` (${get(s).length})` : ''}</a>`,
      )
      .join('')
    const list = get(st)
    const note =
      tab === 'inbox' && ctx.scope === 'club'
        ? '<div class="muted small">質問受付は部門の質問だけです（すべての部門を出しています）。問い合わせは「問い合わせ受付」で見ます。</div>'
        : ''
    const order =
      st === 'waiting'
        ? '<div class="muted small">待たせている時間が長い順です</div>'
        : '<div class="muted small">新しい順です</div>'
    const empty = {
      waiting: tab === 'office' ? '未回答の問い合わせはありません' : '未回答の質問はありません',
      answered: '回答済みのものはありません',
      resolved: '解決したものはありません',
    }[st]
    return `
      <div class="chip-filter" role="tablist">${chips}</div>
      ${note}${list.length ? order : ''}
      ${list.length ? list.map((q) => questionCard(ctx, q, { asker: true })).join('') : `<div class="empty-line">${empty}</div>`}`
  }

  // ---- SCR-24 質問・問い合わせの詳細と回答 ----
  function detail(ctx) {
    const u = ctx.user
    const q = S.question(Number(ctx.params.id))
    // 見られない質問は 404（ほかの保護者の質問があることも知らせない）
    if (!q || !S.canSeeQuestion(u, q)) return null
    const state = S.stateOf(q)
    // 取り下げた質問を答える側が開いた（通知から）：中身は出さない
    if (state === 'withdrawn' && !S.isAsker(u, q))
      return `<div class="empty"><p>この質問は取り下げられました。</p><p><a href="${ctx.menuHref('#/qa')}">質問受付へ戻る</a></p></div>`

    const parts = []
    const left = S.askerLeftLabel(q)
    const closed = S.isClosedDept(q.department_id)
    parts.push(UI.closedBanner(q.department_id))
    parts.push(`
      <div class="detail-head q-head">
        <div class="card-top">${stateBadge(q)}${qScopeBadge(q.department_id)}<span class="muted">${q.department_id == null ? '事務局への問い合わせ' : '指導者への質問'}</span></div>
        <div class="q-asked">質問した人：<b>${esc(userName(q.asked_by))}</b>${left ? `<span class="muted">${esc(left)}</span>` : ''}・${esc(mdhm(q.created_at))}</div>
        ${q.status === 'RESOLVED' ? `<div class="muted small">${esc(md(q.resolved_at))} ${esc(userName(q.resolved_by))}さんが解決にしました</div>` : ''}
        ${q.status === 'WITHDRAWN' ? `<div class="muted small">${esc(mdhm(q.withdrawn_at))} に取り下げました</div>` : ''}
      </div>`)

    parts.push(
      `<div class="q-thread">${S.posts(q)
        .map((p) => postHtml(u, q, p))
        .join('')}</div>`,
    )

    // 答える側にだけ：作った Q&A へのリンクと「Q&A に載せる」
    if (S.isAnswerer(u, q)) {
      const made = S.faqsFromQuestion(q)
      const scope = q.department_id == null ? 'club' : String(q.department_id)
      const links = made
        .map(
          (x) =>
            `<a class="row-link" href="#/qa?tab=faq&scope=${scope}&open=${x.id}">Q&A に載せました：${esc(x.question)}${x.published ? '' : '<span class="muted">（下書き）</span>'}</a>`,
        )
        .join('')
      const btn = S.canMakeFaqFrom(u, q)
        ? `<button class="btn-sub btn-inline" data-action="faq-from" data-q="${q.id}">Q&A に載せる</button>`
        : ''
      if (links || btn) parts.push(`<div class="q-faq">${links}${btn}</div>`)
    }

    if (!closed) parts.push(composer(u, q)) // 閉鎖した部門は、上の帯で書き込めないことを伝える

    const btns = []
    if (S.canResolve(u, q))
      btns.push(
        `<button class="btn-sub" data-action="q-resolve" data-q="${q.id}">解決にする</button>`,
      )
    if (S.canWithdraw(u, q))
      btns.push(
        `<button class="btn-sub danger" data-action="q-withdraw" data-q="${q.id}">質問を取り下げる</button>`,
      )
    if (btns.length) parts.push(`<div class="btn-row q-actions">${btns.join('')}</div>`)
    return parts.join('')
  }

  /** 1 つの書き込み：名前・側・日時・メンションの札・本文・写真・直した印。答える側は右に寄せ、側の文字も出す */
  function postHtml(u, q, p) {
    const answerer = p.side === 'ANSWERER'
    const ms = S.mentions(p)
    const imgs = S.postImages(p)
    const canDelete = S.canDeleteOthersImage(u, q, p)
    const edit = S.canEditPost(u, q, p)
      ? `<button class="btn-sub btn-small push-right" data-action="q-edit-post" data-q="${q.id}" data-p="${p.id}">編集</button>`
      : ''
    return `
      <article class="q-post ${answerer ? 'answerer' : 'asker'} ${p.author_id === u.id ? 'mine' : ''}">
        <div class="q-post-head">
          <b>${esc(userName(p.author_id))}</b><span class="q-side ${answerer ? 'answerer' : ''}">${esc(S.sideLabel(q, p))}</span>
          <span class="muted">${esc(mdhm(p.created_at))}</span>${edit}
        </div>
        ${ms.length ? `<div class="q-mentions">${ms.map((m) => `<span class="mention-tag">@${esc(m.name)}</span>`).join('')}</div>` : ''}
        ${p.body ? `<div class="q-body">${esc(p.body)}</div>` : ''}
        ${
          imgs.length
            ? `<div class="photos">${imgs
                .map(
                  (i) =>
                    `<div class="photo-wrap">${UI.photoButton(i.label, i.id + 100)}${canDelete ? `<button type="button" class="photo-menu" data-action="q-photo-menu" data-q="${q.id}" data-p="${p.id}" data-img="${i.id}" aria-label="写真「${esc(i.label)}」のメニュー">⋯</button>` : ''}</div>`,
                )
                .join('')}</div>`
            : ''
        }
        ${p.edited_at ? `<div class="edited">${esc(mdhm(p.edited_at))} に直しました</div>` : ''}
      </article>`
  }

  /** メンションの選び方：「@」で候補を出し、選んだ人を札で並べる（本文の文字としては持たない） */
  function mentionPicker(cands, deptId) {
    const list = cands.length
      ? cands
          .map(
            (x) =>
              `<label class="check mention-option"><input type="checkbox" name="mention" value="${x.id}" data-name="${esc(x.name)}"> ${esc(x.name)} <span class="muted">${esc(S.candidateRole(x, deptId))}</span></label>`,
          )
          .join('')
      : '<div class="muted small">選べる人がいません</div>'
    return `
      <div class="mention-box">
        <div class="mention-row">
          <button type="button" class="btn-sub btn-small" data-action="q-mention-toggle" aria-label="メンションする人を選ぶ">＠ 呼ぶ人を選ぶ</button>
          <span class="chips" data-chips></span>
        </div>
        <div class="mention-list" hidden>
          <div class="muted small">選んだ人にだけ通知します。選ばなければ、${deptId == null ? '事務局の全員' : '部門の指導者の全員'}に通知します（答える側の書き込みは、質問した人に通知します）。</div>
          ${list}
        </div>
        <span class="field-error" data-for="mention"></span>
      </div>`
  }
  const demoPhoto = () =>
    '<label class="check demo-photo"><input type="checkbox" name="photo"> （デモ）見本の写真を 1 枚付ける <span class="muted small">本番では写真を 4 枚まで選べます</span></label>'

  /** 下の入力欄（書き込めるときだけ）。書き込めないときは、その理由を出す */
  function composer(u, q) {
    const block = S.postBlock(u, q)
    if (block) {
      if (block === 'FORBIDDEN') return ''
      const msg =
        block === 'QUESTION_CLOSED'
          ? q.status === 'RESOLVED'
            ? '解決した質問には書き込めません。続きは新しい質問で聞いてください。'
            : 'この質問は取り下げました。'
          : block === 'ASKER_LEFT'
            ? `質問した人は${S.askerLeftLabel(q).includes('退会') ? 'クラブをやめた' : '部門を抜けた'}ため、書き込めません。解決にはできます。`
            : ERRORS[block]
      return `<div class="notice q-closed">${esc(msg)}</div>`
    }
    const asker = S.isAsker(u, q)
    const canResolveWithSend = !asker || !!q.first_answered_at
    return `
      <form class="form q-composer" data-form="q-post" data-q="${q.id}" data-live="q-mention" novalidate>
        ${mentionPicker(S.mentionCandidates(u, q.department_id, q), q.department_id)}
        <label class="field">${asker ? '続けて聞く' : '回答する'}（2000 文字まで）
          <textarea name="body" rows="3" placeholder="${asker ? '続けて聞きたいことを入力…' : '回答を入力…'}"></textarea>
          <span class="field-error" data-for="body"></span>
        </label>
        ${demoPhoto()}
        <div class="q-send">
          ${canResolveWithSend ? '<label class="check"><input type="checkbox" name="resolve"> 解決にして送る</label>' : '<span></span>'}
          <button class="btn-main btn-inline" type="submit">送信する</button>
        </div>
      </form>`
  }

  /** 札を、チェックした人に合わせて並べ直す */
  function refreshChips(form) {
    const box = form.querySelector('[data-chips]')
    if (!box) return
    box.innerHTML = [...form.querySelectorAll('[name=mention]:checked')]
      .map((x) => `<span class="mention-tag">@${esc(x.dataset.name)}</span>`)
      .join('')
  }
  document.addEventListener('change', (e) => {
    const form = e.target.closest('form[data-live="q-mention"]')
    if (!form) return
    if (e.target.name === 'dept') refreshAskDept(form)
    refreshChips(form)
  })
  App.action('q-mention-toggle', (el) => {
    const list = el.closest('.mention-box').querySelector('.mention-list')
    list.hidden = !list.hidden
  })

  function readPost(form) {
    return {
      body: form.body.value.trim(),
      mentionIds: [...form.querySelectorAll('[name=mention]:checked')].map((x) => Number(x.value)),
      photo: form.photo ? form.photo.checked : false,
      resolve: form.resolve ? form.resolve.checked : false,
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

  App.action('submit:q-post', (form) => {
    const u = S.currentUser()
    const q = S.question(Number(form.dataset.q))
    if (!q) return
    const res = S.addPost(u, q, readPost(form))
    if (res.error === 'VALIDATION_ERROR') return showErrors(form, res.fields)
    if (res.error) {
      UI.toast(ERRORS[res.error] || 'この操作はできません')
      return App.render()
    }
    App.render()
    UI.toast(
      `送信しました${q.status === 'RESOLVED' ? '（解決にしました）' : ''}。${notifiedText(res.notified)}`,
    )
  })

  // ---- 解決にする・取り下げる ----
  App.action('q-resolve', (el) => {
    const u = S.currentUser()
    const q = S.question(Number(el.dataset.q))
    if (!q || !S.canResolve(u, q)) return
    UI.dialog({
      title: '解決にする',
      body: '<p>この質問を解決にします。解決にすると、だれも書き込めなくなります（元に戻せません）。続きは新しい質問で聞きます。</p><p class="muted small">解決にしても、通知は送りません。</p>',
      ok: '解決にする',
      onOk: () => {
        const res = S.resolveQuestion(u, q)
        UI.toast(res.error ? ERRORS[res.error] : '解決にしました')
        App.render()
      },
    })
  })
  App.action('q-withdraw', (el) => {
    const u = S.currentUser()
    const q = S.question(Number(el.dataset.q))
    if (!q || !S.canWithdraw(u, q)) return
    UI.dialog({
      title: '質問を取り下げる',
      body: `<p>この質問を取り下げます。${q.department_id == null ? '事務局' : '指導者'}の一覧から消えます（元に戻せません）。</p><p class="muted small">「自分の質問」には「取り下げ」の印で残ります。通知は送りません。</p>`,
      ok: '取り下げる',
      danger: true,
      onOk: () => {
        const res = S.withdrawQuestion(u, q)
        UI.toast(res.error ? ERRORS[res.error] : '取り下げました')
        App.render()
      },
    })
  })

  // ---- 事務局が、ほかの人の書き込みの写真を消す ----
  App.action('q-photo-menu', (el) => {
    const u = S.currentUser()
    const q = S.question(Number(el.dataset.q))
    const p = q && S.post(Number(el.dataset.p))
    if (!p || !S.canDeleteOthersImage(u, q, p)) return
    UI.dialog({
      title: 'この写真を消す',
      body: `<p>この写真を消します。書いた人（${esc(userName(p.author_id))}）と、この質問を見られる人に見えなくなります。</p><p class="muted small">文は直せません。直した印は付けず、通知も送りません。消した写真は元に戻せません。</p>`,
      ok: 'この写真を消す',
      danger: true,
      onOk: () => {
        S.deleteOthersImage(u, q, p, Number(el.dataset.img))
        UI.toast('写真を消しました')
        App.render()
      },
    })
  })

  // ---- 質問する・問い合わせる（今の画面の上にモーダルで開く） ----
  const actions = (buttons) =>
    `<div class="form-actions"><button type="button" class="btn-sub" data-modal="close">キャンセル</button>${buttons}</div>`

  function openAsk(kind) {
    const u = S.currentUser()
    const office = kind === 'office'
    const depts = S.askableDepts(u)
    if (office ? !S.canInquire(u) : !depts.length) return UI.toast('この質問はできません')
    // 範囲で選んでいる部門を、質問先の最初の値にする
    const scope = new URLSearchParams(location.hash.split('?')[1] || '').get('scope')
    const first = depts.includes(Number(scope)) ? Number(scope) : depts[0]
    const target = office
      ? '<div class="fixed"><span class="badge badge-office">事務局</span> クラブ全体のこと・全体連絡のこと・会費・アプリの使い方など</div><input type="hidden" name="dept" value="">'
      : depts.length > 1
        ? `<select name="dept">${depts.map((id) => `<option value="${id}" ${id === first ? 'selected' : ''}>${esc(S.department(id).name)}の指導者</option>`).join('')}</select>`
        : `<div class="fixed">${UI.scopeBadge(first)} ${esc(S.department(first).name)}の指導者</div><input type="hidden" name="dept" value="${first}">`
    const deptId = office ? null : first
    UI.modal({
      title: office ? '事務局に問い合わせる' : '指導者に質問する',
      body: `
        <form class="form q-ask-form" data-form="q-new" data-live="q-mention" novalidate>
          <p><button type="button" class="link" data-action="q-see-faq">先に Q&A を見る →</button></p>
          <div class="field"><span class="field-label">${office ? '問い合わせ先' : '質問先'}</span>${target}</div>
          <div class="notice small">${office ? '事務局の人だけが見られます。' : '質問した人・その部門の指導者・事務局だけが見られます（ほかの保護者には見えません）。'}急ぎのときは電話でご連絡ください。</div>
          <div data-mention-slot>${mentionPicker(S.mentionCandidates(u, deptId, null), deptId)}</div>
          <label class="field">本文（2000 文字まで。写真があれば空でもよい）
            <textarea name="body" rows="6"></textarea>
            <span class="field-error" data-for="body"></span>
          </label>
          ${demoPhoto()}
          ${actions('<button class="btn-main" type="submit">送信する</button>')}
        </form>`,
    })
  }
  App.action('q-ask', (el) => openAsk(el.dataset.kind))

  /** 質問先を変えたら、メンションの候補を選び直す（ほかの部門の指導者は選べない） */
  function refreshAskDept(form) {
    const u = S.currentUser()
    const deptId = form.dept.value ? Number(form.dept.value) : null
    form.querySelector('[data-mention-slot]').innerHTML = mentionPicker(
      S.mentionCandidates(u, deptId, null),
      deptId,
    )
  }

  App.action('q-see-faq', () => {
    UI.closeModal()
    App.go('#/qa?tab=faq')
  })

  App.action('submit:q-new', (form) => {
    const u = S.currentUser()
    const f = readPost(form)
    f.department_id = form.dept.value ? Number(form.dept.value) : null
    const res = S.createQuestion(u, f)
    if (res.error === 'VALIDATION_ERROR') return showErrors(form, res.fields)
    if (res.error) return UI.toast(ERRORS[res.error] || 'この質問はできません')
    UI.closeModal()
    App.go(`#/questions/${res.question.id}`)
    UI.toast(`送信しました。${notifiedText(res.notified)}`)
  })

  // ---- 書き込みを直す（モーダル） ----
  App.action('q-edit-post', (el) => {
    const u = S.currentUser()
    const q = S.question(Number(el.dataset.q))
    const p = q && S.post(Number(el.dataset.p))
    if (!p || !S.canEditPost(u, q, p)) return UI.toast('この書き込みは直せません')
    const imgs = S.postImages(p)
    const ms = S.mentions(p)
    UI.modal({
      title: p.side === 'ANSWERER' ? '回答を直す' : '書き込みを直す',
      body: `
        <form class="form" data-form="q-edit-post" data-q="${q.id}" data-p="${p.id}" novalidate>
          ${ms.length ? `<div class="field"><span class="field-label">メンション</span><div class="fixed">${ms.map((m) => `<span class="mention-tag">@${esc(m.name)}</span>`).join(' ')} <span class="muted">（直せません）</span></div></div>` : ''}
          <label class="field">本文（2000 文字まで）<textarea name="body" rows="6">${esc(p.body)}</textarea><span class="field-error" data-for="body"></span></label>
          <div class="field"><span class="field-label">写真（${imgs.length} / 4 枚）</span>
            ${imgs.length ? `<div class="photos">${imgs.map((i) => `<label class="photo-del">${UI.photoThumb(i.label, i.id + 100)}<span><input type="checkbox" name="del" value="${i.id}"> ✕ 消す</span></label>`).join('')}</div>` : '<div class="muted small">写真はありません</div>'}
            <div class="muted small">写真を足す操作は、プロトタイプでは省略しています</div>
          </div>
          <div class="muted small">${p.side === 'ANSWERER' ? '保存すると「直しました」の印が付き、質問した人に「回答が直されました」と通知します。' : '保存すると「直しました」の印が付きます。通知は送りません。'}</div>
          ${actions('<button class="btn-main" type="submit">保存</button>')}
        </form>`,
    })
  })

  App.action('submit:q-edit-post', (form) => {
    const u = S.currentUser()
    const q = S.question(Number(form.dataset.q))
    const p = q && S.post(Number(form.dataset.p))
    if (!p) return
    const res = S.editPost(u, q, p, {
      body: form.body.value.trim(),
      deleteImageIds: [...form.querySelectorAll('[name=del]:checked')].map((x) => Number(x.value)),
    })
    if (res.error === 'VALIDATION_ERROR') return showErrors(form, res.fields)
    if (res.unchanged) return UI.toast('変わったところはありません')
    UI.closeModal()
    App.render()
    if (res.error) return UI.toast(ERRORS[res.error])
    UI.toast(`直しました。${notifiedText(res.notified)}`)
  })

  // ---- SCR-25 Q&A の作成・編集（モーダル） ----
  /**
   * o.faqId：編集。o.sourceQuestionId：もとの質問から（範囲はもとの質問と同じ・文を写す）。
   * どちらもなければ、範囲を選んで直接作る
   */
  function openFaq(o) {
    const u = S.currentUser()
    const x = o.faqId ? S.faq(o.faqId) : null
    const q = o.sourceQuestionId ? S.question(o.sourceQuestionId) : null
    if (x && !S.canEditFaqScope(u, x.department_id)) return UI.toast('この Q&A は直せません')
    if (q && !S.canMakeFaqFrom(u, q)) return UI.toast('この質問からは Q&A を作れません')
    const scopes = S.editableFaqScopes(u)
    if (!x && !q && !scopes.length) return UI.toast('Q&A を作れるのは、指導者と事務局です')
    const scopeName = (d) => (d == null ? 'クラブ全体の Q&A' : `${S.department(d).name}の Q&A`)
    let scopeHtml
    let v
    if (x || q) {
      const d = x ? x.department_id : q.department_id
      scopeHtml = `<div class="fixed">${d == null ? UI.scopeBadge(null) : UI.scopeBadge(d)} ${esc(scopeName(d))} <span class="muted">（${x ? '範囲は変えられません' : 'もとの質問と同じ範囲です'}）</span></div><input type="hidden" name="scope" value="${d == null ? 'club' : d}">`
      v = x ? { question: x.question, answer: x.answer } : S.faqDraftFrom(q)
    } else {
      const hint = o.deptHint === 'club' ? null : Number(o.deptHint)
      const pick = scopes.includes(hint) ? hint : (scopes.find((s) => s != null) ?? scopes[0])
      scopeHtml = `<select name="scope">${scopes.map((s) => `<option value="${s == null ? 'club' : s}" ${s === pick ? 'selected' : ''}>${esc(scopeName(s))}</option>`).join('')}</select>`
      v = { question: '', answer: '' }
    }
    const buttons = x
      ? x.published
        ? '<button class="btn-sub" type="submit" value="0">下書きに戻す</button><button class="btn-main" type="submit" value="1">保存</button>'
        : '<button class="btn-sub" type="submit" value="0">下書きのまま保存</button><button class="btn-main" type="submit" value="1">載せる</button>'
      : '<button class="btn-sub" type="submit" value="0">下書きに保存</button><button class="btn-main" type="submit" value="1">載せる</button>'
    UI.modal({
      title: x ? 'Q&A を直す' : q ? 'Q&A に載せる' : 'Q&A を作る',
      body: `
        <form class="form" data-form="faq" ${x ? `data-id="${x.id}"` : ''} ${q ? `data-q="${q.id}"` : ''} novalidate>
          ${q ? '<div class="notice">質問と回答の文を写しました。<b>名前・学年・家庭の事情など、人が分かる言葉を消してから載せてください。</b>写真は写していません。</div>' : ''}
          <div class="field"><span class="field-label">範囲</span>${scopeHtml}<span class="field-error" data-for="scope"></span></div>
          <label class="field">質問（200 文字まで・1 行）<input name="question" value="${esc(v.question)}"><span class="field-error" data-for="question"></span></label>
          <label class="field">答え（2000 文字まで）<textarea name="answer" rows="7">${esc(v.answer)}</textarea><span class="field-error" data-for="answer"></span></label>
          <div class="muted small">Q&A に写真は付けません。作っても・直しても、通知は送りません。${x ? '' : '「下書きに保存」すると、編集できる人だけに見えます。'}</div>
          ${x ? `<div class="danger-zone"><button type="button" class="btn-sub danger" data-action="faq-delete" data-id="${x.id}">この Q&A を消す</button></div>` : ''}
          ${actions(buttons)}
        </form>`,
    })
  }
  App.action('faq-new', (el) => openFaq({ deptHint: el.dataset.dept }))
  App.action('faq-edit', (el) => openFaq({ faqId: Number(el.dataset.id) }))
  App.action('faq-from', (el) => openFaq({ sourceQuestionId: Number(el.dataset.q) }))

  App.action('submit:faq', (form, e) => {
    const u = S.currentUser()
    const published = e.submitter ? e.submitter.value === '1' : true
    const f = {
      department_id: form.scope.value === 'club' ? null : Number(form.scope.value),
      question: form.question.value.trim(),
      answer: form.answer.value.trim(),
      published,
    }
    if (showErrors(form, S.validateFaq(f))) return
    const x = form.dataset.id ? S.faq(Number(form.dataset.id)) : null
    if (form.dataset.q) f.source_question_id = Number(form.dataset.q)
    const res = x ? S.updateFaq(u, x, f) : S.createFaq(u, f)
    if (res.error) return UI.toast(ERRORS[res.error] || 'この Q&A は保存できません')
    UI.closeModal()
    UI.toast(published ? (x ? '保存しました' : 'Q&A に載せました') : '下書きに保存しました')
    // もとの質問から作ったときは、その質問の画面のまま（「Q&A に載せました」が出る）
    if (f.source_question_id) return App.render()
    const scope = f.department_id == null ? 'club' : f.department_id
    App.go(`#/qa?tab=faq&scope=${scope}&open=${res.faq.id}`)
  })

  App.action('faq-move', (el) => {
    const u = S.currentUser()
    const x = S.faq(Number(el.dataset.id))
    if (!x) return
    S.moveFaq(u, x, el.dataset.dir)
    App.render()
  })

  App.action('faq-delete', (el) => {
    const u = S.currentUser()
    const x = S.faq(Number(el.dataset.id))
    if (!x) return
    UI.dialog({
      title: 'この Q&A を消す',
      body: `<p>「${esc(x.question)}」を消します。元に戻せません。</p>${x.source_question_id ? '<p class="muted small">もとの質問は消えません（質問の「Q&A に載せました」も消えます）。</p>' : ''}`,
      ok: '消す',
      danger: true,
      onOk: () => {
        S.deleteFaq(u, x)
        UI.closeModal()
        UI.toast('Q&A を消しました')
        App.render()
      },
    })
  })

  const notChild = (u) => !S.isChild(u)
  App.route('/qa', {
    // 部門なしの会員は、質問はできず問い合わせだけ（画面設計書 1.5 のメニューと同じ名前）
    title: (u) => (S.showsScope(u) ? '質問・Q&A' : '問い合わせ・Q&A'),
    scope: true,
    records: true,
    allow: notChild,
    render: qaPage,
  })
  App.route('/questions/:id', {
    title: (u) => (S.showsScope(u) ? '質問・問い合わせ' : '問い合わせ'),
    back: true,
    allow: notChild,
    render: detail,
  })
})(window)
