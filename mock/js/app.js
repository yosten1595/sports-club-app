/*
 * 画面の切り替え（ハッシュ #/... のルーター）・ログイン・デモ用の切り替え
 * 画面は App.route(path, 定義) で足す。定義：
 *   title   … ヘッダーの画面名（ロールで変えるときは (user) => 画面名）
 *   allow   … (user) => 見られるか。見られなければ 404（画面があることも知らせない。画面設計書 1.3）
 *   render  … (ctx) => HTML。ctx = { user, params, query, scope, now, path }
 *   scope   … ヘッダーに範囲の切り替えを出すか
 *   records … 閉鎖した部門の記録を見られるか（事務局が ?scope= に閉鎖した部門を指定したとき。ctx.record に部門が入る）
 *   back    … ヘッダーに「←」を出すか
 *   public  … ログインしなくても開けるか（ログイン中に開くとホームへ移す）
 *   anyone  … public の画面を、ログイン中でもそのまま開く（招待からの登録）
 * ctx.menuHref(href) … メニューのリンク。行き先に範囲の切り替えがあれば、今の範囲を付ける
 * ボタンの動きは data-action="名前" と App.action(名前, (el, e) => …) で結び付ける。
 */
;(function (root) {
  'use strict'

  const { esc, icon } = root.U
  const S = root.Store
  const UI = root.UI

  const routes = []
  const actions = {}

  function route(path, def) {
    const keys = []
    const re = new RegExp(
      `^${path.replace(/\//g, '\\/').replace(/:(\w+)/g, (_, k) => {
        keys.push(k)
        return '([^/]+)'
      })}$`,
    )
    routes.push({ path, re, keys, ...def })
  }
  const action = (name, fn) => {
    actions[name] = fn
  }

  function parseHash() {
    const raw = location.hash.replace(/^#/, '') || '/'
    const [path, qs] = raw.split('?')
    const query = Object.fromEntries(new URLSearchParams(qs || ''))
    return { path: path || '/', query }
  }

  function go(hash) {
    if (location.hash === hash) render()
    else location.hash = hash
  }

  // ---- 範囲を、メニューで移った先にも引き継ぐ（calendar-contacts.md 5.1） ----
  // 範囲の切り替えがない画面（予定の詳細など）をはさんでも続くように、最後に開いた範囲を覚えておく
  let lastScope = { userId: null, scope: 'all' }
  function menuHref(user, href) {
    const target = routes.find((r) => r.re.test(href.slice(1)))
    if (!user || !target || !target.scope || !S.showsScope(user)) return href
    const scope = lastScope.userId === user.id ? S.normalizeScope(user, lastScope.scope) : 'all'
    return scope === 'all' ? href : `${href}?scope=${scope}`
  }

  /** 今の URL のクエリを書き換えて開き直す（範囲の切り替えで使う） */
  function setQuery(patch) {
    const { path, query } = parseHash()
    const q = new URLSearchParams({ ...query, ...patch })
    go(`#${path}?${q.toString()}`)
  }

  // ---- ログインの回数の制限（account.md 5.6：入力したアカウントごとに 1 分に 5 回） ----
  const failures = {}
  function tooMany(idText) {
    const key = idText.trim().toLowerCase()
    const now = Date.now()
    failures[key] = (failures[key] || []).filter((t) => now - t < 60 * 1000)
    if (failures[key].length >= 5) return Math.ceil((60 * 1000 - (now - failures[key][0])) / 1000)
    return 0
  }

  // ---- 戻ったときのスクロールの位置（画面設計書 6 章） ----
  // 履歴の 1 つ 1 つに印（scrollKey）を付け、その印ごとにスクロールの位置を覚える。
  // 印がもう付いている履歴は、戻る・進むで来たか、同じ画面の描き直し → 覚えた位置に戻す。
  // 印がない履歴は、新しく開いた画面 → いちばん上から出す。
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual' // ブラウザ任せにしない
  const scrollMemo = {}
  let currentKey = null
  function historyKey() {
    const state = history.state || {}
    if (state.scrollKey) return { key: state.scrollKey, revisit: true }
    const key = `k${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    history.replaceState({ ...state, scrollKey: key }, '')
    return { key, revisit: false }
  }
  window.addEventListener(
    'scroll',
    () => {
      if (currentKey) scrollMemo[currentKey] = window.scrollY
    },
    { passive: true },
  )

  function render() {
    const { path, query } = parseHash()
    const user = S.currentUser()
    const app = document.getElementById('app')
    let found = null
    let params = {}
    for (const r of routes) {
      const m = path.match(r.re)
      if (m) {
        found = r
        params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]))
        break
      }
    }
    if (!user && !(found && found.public)) {
      sessionStorage.setItem('sports-club-mock-return', location.hash)
      return go('#/login')
    }
    // ログイン中に開くとホームへ。招待からの登録（anyone）は、ログイン中の人に案内を出すので移さない
    if (user && found && found.public && !found.anyone) return go(homeHash(user))
    // 事務局が / を開くと全体の状況（dashboard.md 5.7）
    if (user && path === '/' && S.isOffice(user)) return go('#/admin')
    // 事務局以外が /home を開くと / と同じ
    if (user && path === '/home' && !S.isOffice(user)) return go('#/')

    const ctx = { user, params, query, path, now: new Date() }
    if (user) ctx.scope = S.normalizeScope(user, query.scope)
    // 見られない部門が範囲に指定されたら 404。閉鎖した部門は、事務局が記録の画面で開いたときだけ出す
    let hiddenScope = false
    const allowed = found && (!found.allow || (user && found.allow(user, ctx)))
    if (user && allowed && found.scope && S.isHiddenScope(user, query.scope)) {
      const id = Number(query.scope)
      if (found.records && S.canReadRecords(user, id)) {
        ctx.record = S.department(id)
        ctx.scope = String(id)
      } else hiddenScope = true
    }

    // 閉鎖した部門の記録と 404 は、ふだんの範囲ではないので覚えない
    if (user && allowed && found.scope && !ctx.record && !hiddenScope)
      lastScope = { userId: user.id, scope: ctx.scope }
    ctx.menuHref = (href) => menuHref(user, href)

    let html
    let title
    let shown = false // 画面を出せたか（404 でないか）
    if (hiddenScope) {
      html = notFound(ctx, `#${path}`)
      title = 'ページが見つかりません'
    } else if (found && (!user || !found.allow || found.allow(user, ctx))) {
      const body = found.render(ctx)
      if (body == null) {
        html = notFound(ctx)
        title = 'ページが見つかりません'
      } else {
        // 予定・連絡・質問・トークなどを開いたら、その画面についての通知も既読にする（ベルの数より先に）
        if (user) S.readNotificationsAt(user, path)
        title = typeof found.title === 'function' ? found.title(user) : found.title
        html = found.public ? body : UI.shell(ctx, { ...found, title }, body)
        shown = true
      }
    } else {
      html = notFound(ctx)
      title = 'ページが見つかりません'
    }
    UI.closeModal() // ほかの画面に移ったら、開いていたモーダルは閉じる
    const { key, revisit } = historyKey()
    currentKey = null // 中身を入れ替える間のスクロールは覚えない（短い画面で位置が 0 に縮むため）
    app.innerHTML = html
    if (shown && found.after) found.after(app, ctx)
    document.title = `${title} - クラブ連絡アプリ（プロトタイプ）`
    renderDemoBar(user)
    window.scrollTo(0, revisit ? scrollMemo[key] || 0 : 0)
    currentKey = key
  }

  /** allHref：範囲が見られない部門だったとき、同じ画面を「すべて」で開くリンク（calendar-contacts.md 11 章） */
  function notFound(ctx, allHref) {
    const back = allHref
      ? `<p>見つかりませんでした。</p><p><a href="${esc(allHref)}">すべてに戻る</a></p>`
      : '<p>ページが見つかりません。</p><p><a href="#/">ホームへ戻る</a></p>'
    const body = `<div class="empty"><div class="empty-big">404</div>${back}</div>`
    return ctx.user ? UI.shell(ctx, { title: 'ページが見つかりません', back: true }, body) : body
  }

  const homeHash = (u) => (S.isOffice(u) ? '#/admin' : '#/')

  // ---- デモ用の切り替え（本番にはないもの） ----
  const DEMO_LABELS = [
    ['office', '事務局', 'office'],
    ['coach', '指導者', 'coach'],
    ['parent', '保護者', 'guardian'],
    ['child', '子（生徒）', 'child'],
    ['member', '部門なしの会員', 'member'],
  ]
  function renderDemoBar(user) {
    let bar = document.getElementById('demo')
    if (!bar) {
      bar = document.createElement('div')
      bar.id = 'demo'
      document.body.appendChild(bar)
    }
    const demo = S.db().demo
    const open = bar.classList.contains('open')
    const others = S.db()
      .users.filter((u) => !u.deleted_at)
      .map(
        (u) =>
          `<option value="${u.id}" ${user && user.id === u.id ? 'selected' : ''}>${esc(u.name)}（${esc(S.roleSummary(u))}）</option>`,
      )
      .join('')
    bar.className = open ? 'open' : ''
    bar.innerHTML = `
      <button class="demo-toggle" data-action="demo-toggle" aria-expanded="${open}">デモ${user ? `：${esc(user.family_name)}` : ''}</button>
      <div class="demo-panel" role="dialog" aria-label="デモ用の切り替え">
        <div class="demo-head">デモ用の切り替え <span class="muted">（本番にはありません）</span></div>
        <div class="demo-roles">
          ${DEMO_LABELS.map(
            ([key, label]) =>
              `<button class="demo-role ${user && user.id === demo[key] ? 'on' : ''}" data-action="demo-switch" data-user="${demo[key]}">${label}<small>${esc(S.user(demo[key]).name)}</small></button>`,
          ).join('')}
        </div>
        <label class="demo-label">ほかの人（全 ${S.db().users.length} 人）
          <select data-action="demo-select"><option value="">選ぶ…</option>${others}</select>
        </label>
        ${user ? `<div class="demo-now">いま：${esc(user.name)}<br><span class="muted">${esc(S.roleSummary(user))}</span></div>` : ''}
        <div class="demo-actions">
          ${user ? '<button class="btn-sub" data-action="logout">ログアウト</button>' : ''}
          <button class="btn-sub danger" data-action="demo-reset">デモのデータを最初に戻す</button>
        </div>
      </div>`
  }

  function switchTo(userId) {
    S.setSession(userId)
    document.getElementById('demo').classList.remove('open')
    const u = S.user(userId)
    UI.toast(`${u.name}さんに切り替えました`)
    go(homeHash(u))
  }

  action('demo-toggle', () => {
    document.getElementById('demo').classList.toggle('open')
    renderDemoBar(S.currentUser())
  })
  action('demo-switch', (el) => switchTo(Number(el.dataset.user)))
  action('demo-select', (el) => el.value && switchTo(Number(el.value)))
  action('demo-reset', () => {
    if (!confirm('デモのデータを最初に戻します。押した出欠などは消えます。よろしいですか？')) return
    S.reset()
    UI.toast('デモのデータを最初に戻しました')
    render()
  })
  action('logout', () => logout())
  /** ログアウト：先にこの端末の Web Push の登録を消す（notification.md 5.6） */
  function logout() {
    S.disablePush()
    S.setSession(null)
    document.getElementById('demo').classList.remove('open')
    go('#/login')
  }
  action('back', () => {
    if (history.length > 1) history.back()
    else go('#/')
  })
  action('scope', (el) => setQuery({ scope: el.value }))

  // ---- SCR-01 ログイン ----
  route('/login', {
    title: 'ログイン',
    public: true,
    render: () => `
      <div class="login">
        <h1 class="login-title">クラブ連絡アプリ</h1>
        <p class="login-club">${esc(S.db().club_settings.name)}</p>
        <form class="form" data-form="login" novalidate>
          <label>メールアドレス または ログインID
            <input name="account" autocomplete="username" required>
          </label>
          <label>パスワード
            <span class="pw"><input name="password" type="password" autocomplete="current-password" required><button type="button" class="icon-btn" data-action="toggle-pw" aria-label="パスワードを表示">${icon('eye')}</button></span>
          </label>
          <div class="form-error" id="login-error" role="alert"></div>
          <button class="btn-main" type="submit">ログイン</button>
        </form>
        <p><a href="#/password/forgot">パスワードを忘れた方</a></p>
        <p class="muted small">※ アカウントは招待制です。クラブの事務局にお問い合わせください。</p>
        <div class="login-demo">
          <div class="login-demo-title">デモ用のアカウント（パスワードはすべて <code>${esc(root.MockData.PASSWORD)}</code>）</div>
          <table>
            ${DEMO_LABELS.map(([key, label]) => {
              const u = S.user(S.db().demo[key])
              return `<tr><th>${label}</th><td><button type="button" class="link" data-action="fill-login" data-id="${esc(u.email || u.login_id)}">${esc(u.email || u.login_id)}</button></td></tr>`
            }).join('')}
          </table>
          <p class="muted small">画面の右下の「デモ」から、ログインし直さずに切り替えることもできます。</p>
        </div>
      </div>`,
  })
  action('toggle-pw', (el) => {
    const input = el.parentElement.querySelector('input')
    input.type = input.type === 'password' ? 'text' : 'password'
  })
  action('fill-login', (el) => {
    const form = document.querySelector('[data-form="login"]')
    form.account.value = el.dataset.id
    form.password.value = root.MockData.PASSWORD
    form.password.focus()
  })

  function submitLogin(form) {
    const idText = form.account.value
    const err = document.getElementById('login-error')
    const wait = tooMany(idText)
    if (wait) {
      err.textContent = `ログインに続けて失敗しました。${wait} 秒ほど待ってから、もう一度お試しください。`
      return
    }
    const u = S.findLogin(idText)
    if (!u || u.password !== form.password.value) {
      const key = idText.trim().toLowerCase()
      failures[key] = [...(failures[key] || []), Date.now()]
      // どちらが違うかは言わない（SCR-01）
      err.textContent = 'メールアドレス（ログイン ID）またはパスワードが違います'
      return
    }
    S.setSession(u.id)
    const back = sessionStorage.getItem('sports-club-mock-return')
    sessionStorage.removeItem('sports-club-mock-return')
    go(back && back !== '#/login' ? back : homeHash(u))
  }

  // ---- イベントの結び付け ----
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]')
    if (!el || el.tagName === 'SELECT') return
    const fn = actions[el.dataset.action]
    if (fn) {
      e.preventDefault()
      fn(el, e)
    }
  })
  document.addEventListener('change', (e) => {
    const el = e.target.closest('select[data-action]')
    if (el && actions[el.dataset.action]) actions[el.dataset.action](el, e)
  })
  document.addEventListener('submit', (e) => {
    const form = e.target.closest('form[data-form]')
    if (!form) return
    e.preventDefault()
    if (form.dataset.form === 'login') submitLogin(form)
    else if (actions[`submit:${form.dataset.form}`]) actions[`submit:${form.dataset.form}`](form, e)
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.getElementById('demo')?.classList.remove('open')
      // 上に重なっているものから閉じる（確認ダイアログ → 入力のモーダル）
      if (UI.isDialogOpen()) UI.closeDialog()
      else UI.requestCloseModal()
    }
  })
  window.addEventListener('hashchange', render)

  root.App = { route, action, go, render, setQuery, homeHash, logout }

  // すべてのスクリプトを読み込んでから最初の画面を出す
  window.addEventListener('DOMContentLoaded', () => {
    S.load()
    render()
  })
})(window)
