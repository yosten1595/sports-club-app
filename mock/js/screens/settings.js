/*
 * SCR-03 パスワードの再設定・SCR-40 設定・SCR-41 子どものアカウント・SCR-42 通知の一覧（6 つ目の 1 回目の PR）
 * 決まり：account.md、notification.md、message.md 5.7
 * 名前・携帯番号・子どものアカウントの作成と編集は、今の画面の上に開くモーダルで入れる。
 */
;(function (root) {
  'use strict'

  const { esc, icon, relDay } = root.U
  const S = root.Store
  const UI = root.UI
  const App = root.App

  /** フォームの下のエラーを出す（data-for の名前ごと）。エラーがあれば true */
  function showErrors(f, fields) {
    // 名前の 4 つの欄は、枠を赤くし、文は下に 1 つずつ出す。空の欄（文が ''）は、枠だけにする
    const names = ['family_name', 'given_name', 'family_name_kana', 'given_name_kana']
    for (const x of names) f[x]?.setAttribute('aria-invalid', String(x in fields))
    const text = [...new Set(names.map((x) => fields[x]).filter(Boolean))].join('\n')
    if (text) fields = { ...fields, person_name: text }
    f.querySelectorAll('.field-error').forEach((x) => (x.textContent = fields[x.dataset.for] || ''))
    return Object.keys(fields).length > 0
  }
  const err = (name) => `<span class="field-error" data-for="${name}"></span>`
  const NAME_NOTE =
    '<div class="muted small">本名のフルネームを入れてください（ニックネームは使えません）。漢字の名前は漢字で、漢字のない名前はひらがな・カタカナで入れます。ふりがなはひらがなでお願いします</div>'
  /** 姓・名・せい・めいの入力欄 */
  const nameFields = (p) => `
    <div class="name-grid">
      <label class="field">姓<input name="family_name" maxlength="20" value="${esc(p ? p.family_name : '')}" autocomplete="family-name"></label>
      <label class="field">名<input name="given_name" maxlength="20" value="${esc(p ? p.given_name : '')}" autocomplete="given-name"></label>
      <label class="field">せい<input name="family_name_kana" maxlength="20" value="${esc(p ? p.family_name_kana : '')}"></label>
      <label class="field">めい<input name="given_name_kana" maxlength="20" value="${esc(p ? p.given_name_kana : '')}"></label>
    </div>
    ${err('person_name')}
    ${NAME_NOTE}`
  const nameValues = (f) => ({
    family_name: f.family_name.value,
    given_name: f.given_name.value,
    family_name_kana: f.family_name_kana.value,
    given_name_kana: f.given_name_kana.value,
  })
  const PW_NOTE =
    '<div class="muted small">8 文字以上で、半角の英字と数字を入れてください（記号も使えます）</div>'
  const passwordFields = () => `
    <label class="field">新しいパスワード<span class="pw"><input name="password" type="password" autocomplete="new-password"><button type="button" class="icon-btn" data-action="toggle-pw" aria-label="パスワードを表示">${icon('eye')}</button></span>${err('password')}</label>
    <label class="field">新しいパスワード（確認）<input name="confirm" type="password" autocomplete="new-password">${err('confirm')}</label>
    ${PW_NOTE}`
  // 管理の画面（admin.js）・招待からの登録でも使う
  root.Forms = { showErrors, err, nameFields, nameValues, passwordFields }

  // ---- SCR-03 パスワードの再設定 ----
  App.route('/password/forgot', {
    title: 'パスワードの再設定',
    public: true,
    render: () => `
      <div class="login">
        <h1 class="login-title">パスワードの再設定</h1>
        <p class="login-club">登録しているメールアドレスに、パスワードを決め直すためのリンクを送ります。</p>
        <form class="form" data-form="pw-forgot" novalidate>
          <label>メールアドレス<input name="email" type="email" autocomplete="email" inputmode="email"></label>
          <div class="form-error" id="pw-forgot-error" role="alert"></div>
          <button class="btn-main" type="submit">再設定のメールを送る</button>
        </form>
        <div id="pw-forgot-done"></div>
        <p class="muted small">ログイン ID でログインしている人（メールアドレスのない子ども）は、保護者にパスワードを設定し直してもらってください。</p>
        <p><a href="#/login">ログインへ戻る</a></p>
      </div>`,
  })
  App.action('submit:pw-forgot', (f) => {
    const errEl = document.getElementById('pw-forgot-error')
    const done = document.getElementById('pw-forgot-done')
    const res = S.requestReset(f.email.value)
    done.innerHTML = ''
    if (res.error === 'LOGIN_ID') {
      errEl.textContent =
        'ログイン ID で使っている人は、保護者にパスワードを設定し直してもらってください。'
      return
    }
    if (res.error === 'VALIDATION_ERROR') {
      errEl.textContent = 'メールアドレスの形が正しくありません'
      return
    }
    if (res.error === 'TOO_MANY') {
      errEl.textContent = `回数が多すぎます。${res.wait} 分ほど待ってからお試しください。`
      return
    }
    errEl.textContent = ''
    // 登録の有無で文を変えない（account.md UC-ACC-05）
    done.innerHTML = `
      <div class="notice">登録されているアドレスなら、再設定のメールを送りました。メールのリンクは 1 時間使えます。<br><span class="muted small">メールが届かないときは、迷惑メールのフォルダも確かめてください。</span></div>
      <div class="demo-box">
        <div class="demo-link">（デモ）本番では、ここから先はメールで届きます</div>
        ${
          res.demoToken
            ? `<a class="btn-sub" href="#/password/reset/${esc(res.demoToken)}">届いたメールのリンクを開く</a>`
            : '<div class="muted small">登録のないアドレスなので、メールは届きません（画面の文は、登録があるときと同じです）</div>'
        }
      </div>`
  })

  App.route('/password/reset/:token', {
    title: '新しいパスワード',
    public: true,
    render: (ctx) => {
      const u = S.resetTarget(ctx.params.token)
      if (!u)
        return `
          <div class="login">
            <h1 class="login-title">パスワードの再設定</h1>
            <div class="notice">このリンクは使えません。もう一度メールを送ってください。</div>
            <p><a href="#/password/forgot">再設定のメールを送る</a></p>
            <p><a href="#/login">ログインへ戻る</a></p>
          </div>`
      return `
        <div class="login">
          <h1 class="login-title">新しいパスワード</h1>
          <p class="login-club">${esc(u.email)}</p>
          <form class="form" data-form="pw-reset" data-token="${esc(ctx.params.token)}" novalidate>
            ${passwordFields()}
            <div class="form-error" id="pw-reset-error" role="alert"></div>
            <button class="btn-main" type="submit">パスワードを変える</button>
          </form>
          <p class="muted small">変えると、すべての端末でログインが切れます。新しいパスワードでログインし直してください。</p>
        </div>`
    },
  })
  App.action('submit:pw-reset', (f) => {
    const res = S.resetPassword(f.dataset.token, {
      password: f.password.value,
      confirm: f.confirm.value,
    })
    if (res.error === 'INVALID_TOKEN') return App.render()
    if (res.error) return showErrors(f, res.fields)
    UI.toast('パスワードを変えました。新しいパスワードでログインしてください')
    App.go('#/login')
  })

  // ---- SCR-40 設定 ----
  App.route('/settings', {
    title: '設定',
    back: true,
    render: (ctx) => {
      const u = ctx.user
      return [accountSection(u), phoneSection(u), notifySection(u), pushSection(u), otherSection(u)]
        .filter(Boolean)
        .join('')
    },
  })

  function accountSection(u) {
    const child = S.isChild(u)
    return `
      <section class="section">
        <h2 class="section-title">アカウント</h2>
        <div class="card pad">
          <div class="kv"><span>名前</span><strong>${esc(u.name)}</strong></div>
          <div class="kv"><span>ふりがな</span>${esc(u.name_kana)}</div>
          <div class="kv"><span>${u.email ? 'メールアドレス' : 'ログイン ID'}</span>${esc(u.email || u.login_id)}</div>
          <div class="kv"><span>ロール</span>${esc(S.roleSummary(u))}</div>
          ${
            child
              ? '<p class="muted small">名前を直すときは、保護者にお願いしてください。</p>'
              : '<div class="btn-row"><button class="btn-sub" data-action="set-name">名前を直す</button></div>'
          }
          <p class="muted small">メールアドレスとログイン ID は変えられません。</p>
        </div>
      </section>`
  }

  function phoneSection(u) {
    if (!S.canEditPhone(u)) return ''
    const where = [
      S.isOffice(u) ? '事務局の番号は、会員全員の連絡先に出ます' : '',
      S.hasRole(u, 'COACH') ? '指導者の番号は、自分の部門の人の連絡先に出ます' : '',
    ].filter(Boolean)
    return `
      <section class="section">
        <h2 class="section-title">携帯番号</h2>
        <div class="card pad">
          <div class="kv"><span>番号</span>${u.phone ? esc(S.formatPhone(u.phone)) : '<span class="muted">登録していません</span>'}</div>
          <div class="kv"><span>連絡先に載せる</span>${u.phone_public ? '載せる' : '載せない'}</div>
          <p class="muted small">${esc(where.join('。'))}。</p>
          <div class="btn-row"><button class="btn-sub" data-action="set-phone">携帯番号を直す</button></div>
        </div>
      </section>`
  }

  function notifySection(u) {
    if (!S.canChangeSettings(u)) return '' // 子どもは通知の設定を変えられない（最初の値を使う）
    const T = S.NOTIFICATION_TYPES
    const rows = S.settingTypes(u)
      .map((type) => {
        const v = S.channelSetting(u, type)
        const box = (ch, on, disabled) =>
          `<input type="checkbox" data-notify="${type}" data-channel="${ch}" ${on ? 'checked' : ''} ${disabled ? 'disabled' : ''} aria-label="${esc(T[type].label)}の${ch === 'email' ? 'メール' : 'Web Push'}">`
        const mode =
          type === 'MESSAGE'
            ? `<tr class="ntf-sub"><td colspan="3"><label class="field">知らせ方
                <select data-action="set-msg-mode">${Object.entries(S.MODE_LABELS)
                  .map(
                    ([k, l]) =>
                      `<option value="${k}" ${S.globalMode(u) === k ? 'selected' : ''}>${esc(l)}</option>`,
                  )
                  .join('')}</select></label>
                <div class="muted small">「開くまで 1 件」は、トークを開くまでは 1 件だけ知らせます。「オフ」は、ベルの一覧にも入れません。トークごとにも変えられます（トークの ︙ から）</div></td></tr>`
            : ''
        return `<tr><th>${esc(T[type].label)}</th><td>${u.email ? box('email', v.email) : '−'}</td><td>${box('push', v.push)}</td></tr>${mode}`
      })
      .join('')
    return `
      <section class="section">
        <h2 class="section-title">通知</h2>
        <div class="card pad">
          <p class="small">緊急連絡は、設定に関係なくお知らせします。</p>
          <table class="ntf-table">
            <thead><tr><th>種類</th><th>メール</th><th>Web Push</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
          ${u.email ? '' : '<p class="muted small">メールアドレスが登録されていないので、メールでは届きません。</p>'}
          <p class="muted small">止めた種類も、通知の一覧には入ります。変えるとすぐに保存します。</p>
        </div>
      </section>`
  }

  function pushSection(u) {
    const block = S.pushBlock()
    const on = S.pushOnHere(u)
    let body
    if (block === 'IOS_NOT_INSTALLED') {
      body = `<div class="notice small">iPhone・iPad では、ホーム画面に追加したアプリから開いたときだけ通知を受け取れます。<br>Safari の下の共有ボタン（□↑）→「ホーム画面に追加」を押し、ホーム画面のアイコンから開いてください。</div>
        <button class="btn-sub" disabled>オンにする</button>`
    } else if (block === 'DENIED') {
      body = `<div class="notice small">ブラウザの設定で通知が止められています。<br>アドレスバーの左のマーク（鍵の形など）→「サイトの設定」→「通知」を「許可」にしてから、もう一度開いてください。</div>
        <button class="btn-sub" disabled>オンにする</button>`
    } else {
      body = `<div class="kv"><span>この端末</span>${on ? '受け取る' : '受け取らない'}</div>
        <button class="${on ? 'btn-sub' : 'btn-main btn-inline'}" data-action="push-toggle">${on ? 'オフにする' : 'オンにする'}</button>`
    }
    return `
      <section class="section">
        <h2 class="section-title">この端末で通知を受け取る（Web Push）</h2>
        <div class="card pad">
          ${body}
          <p class="muted small">端末ごとに決めます。ログアウトすると、この端末には届かなくなります。</p>
          <label class="field demo-box">（デモ）この端末
            <select data-action="push-device">${Object.entries(S.DEVICES)
              .map(
                ([k, l]) =>
                  `<option value="${k}" ${S.deviceKind() === k ? 'selected' : ''}>${esc(l)}</option>`,
              )
              .join('')}</select>
            <span class="demo-link">本番では、端末とブラウザから自動で分かります</span>
          </label>
        </div>
      </section>`
  }

  function otherSection(u) {
    return `
      <section class="section">
        <div class="menu-list">
          ${S.canSeeChildren(u) ? `<a class="menu-item" href="#/settings/children"><span>${icon('user')}</span>子どものアカウント<span class="chev">›</span></a>` : ''}
          <button class="menu-item danger-link" data-action="logout"><span>${icon('logout')}</span>ログアウト</button>
        </div>
      </section>`
  }

  // 名前を直す（モーダル）
  App.action('set-name', () => {
    UI.modal({
      title: '名前を直す',
      body: `<form class="form" data-form="own-name" novalidate>${nameFields(S.currentUser())}
        <div class="form-actions"><button type="button" class="btn-sub" data-modal="close">キャンセル</button><button class="btn-main" type="submit">保存</button></div></form>`,
    })
  })
  App.action('submit:own-name', (f) => {
    const res = S.updateOwnName(S.currentUser(), nameValues(f))
    if (res.error === 'FORBIDDEN') return UI.toast('子どもは名前を変えられません')
    if (res.error) return showErrors(f, res.fields)
    UI.closeModal()
    UI.toast('保存しました')
    App.render()
  })

  // 携帯番号を直す（モーダル）
  App.action('set-phone', () => {
    const u = S.currentUser()
    UI.modal({
      title: '携帯番号を直す',
      body: `<form class="form" data-form="own-phone" novalidate>
        <label class="field">携帯番号（任意）<input name="phone" type="tel" inputmode="tel" value="${esc(u.phone ? S.formatPhone(u.phone) : '')}" placeholder="090-1234-5678">${err('phone')}</label>
        <label class="check"><input type="checkbox" name="phone_public" ${u.phone_public ? 'checked' : ''}> 連絡先に載せる</label>${err('phone_public')}
        <p class="muted small">${S.isOffice(u) ? '事務局の番号は、会員全員に出ます。' : ''}${S.hasRole(u, 'COACH') ? '指導者の番号は、自分の部門の人に出ます。' : ''}載せないときは、名前だけが出ます。</p>
        <div class="form-actions"><button type="button" class="btn-sub" data-modal="close">キャンセル</button><button class="btn-main" type="submit">保存</button></div></form>`,
    })
  })
  App.action('submit:own-phone', (f) => {
    const res = S.updatePhone(S.currentUser(), {
      phone: f.phone.value,
      phone_public: f.phone_public.checked,
    })
    if (res.error === 'FORBIDDEN') return UI.toast('携帯番号を載せられるのは、事務局と指導者です')
    if (res.error) return showErrors(f, res.fields)
    UI.closeModal()
    UI.toast('保存しました')
    App.render()
  })

  // 通知の種類ごとのオン・オフ（押すたびに、その種類だけを保存する）
  document.addEventListener('change', (e) => {
    const box = e.target.closest('input[data-notify]')
    if (!box) return
    const u = S.currentUser()
    const type = box.dataset.notify
    const channel = box.dataset.channel
    const save = (on) => {
      const res = S.setChannel(u, type, channel, on)
      if (res.error) {
        UI.toast('保存できませんでした')
        return App.render()
      }
      UI.toast('保存しました')
    }
    // 予定のメール・Web Push を両方オフにするときは、注意を出す（止めることはできる）
    const other = S.channelSetting(u, type)[channel === 'email' ? 'push' : 'email']
    const otherShown = channel === 'email' || !!u.email
    if (type === 'EVENT' && !box.checked && (!other || !otherShown)) {
      box.checked = true // 「止める」を押すまでは、オンのまま
      return UI.dialog({
        title: '予定の通知を止めますか？',
        body: '<p>止めると、当日の中止・場所の変更にも気づきにくくなります（通知の一覧には残ります）。</p>',
        ok: '止める',
        danger: true,
        onOk: () => {
          box.checked = false
          save(false)
        },
      })
    }
    save(box.checked)
  })
  App.action('set-msg-mode', (el) => {
    const res = S.setMessageMode(S.currentUser(), el.value)
    UI.toast(res.error ? '保存できませんでした' : '保存しました')
  })
  App.action('push-toggle', () => {
    const u = S.currentUser()
    if (S.pushOnHere(u)) {
      S.disablePush()
      UI.toast('この端末では通知を受け取りません')
    } else {
      const res = S.enablePush(u)
      if (res.error) return App.render()
      UI.toast('この端末で通知を受け取ります（プロトタイプでは届きません）')
    }
    App.render()
  })
  App.action('push-device', (el) => {
    S.setDeviceKind(el.value)
    App.render()
  })

  // ---- SCR-41 子どものアカウント ----
  App.route('/settings/children', {
    title: '子どものアカウント',
    back: true,
    allow: (u) => S.canSeeChildren(u),
    render: (ctx) => {
      const u = ctx.user
      const kids = S.children(u)
      const list = kids.length
        ? kids.map((c) => childCard(u, c)).join('')
        : '<div class="empty-line">まだ子どものアカウントはありません。メールアドレスのない子どもは、ここで作ったログイン ID とパスワードでログインします。</div>'
      return `
        ${S.canCreateChild(u) ? '<div class="btn-row"><button class="btn-main btn-inline" data-action="child-new">＋ 子どものアカウントを作る</button></div>' : ''}
        <section class="section">${list}</section>
        <p class="muted small">2 つ目の部門への所属や、保護者の結び付けは、事務局に頼んでください。</p>`
    },
  })
  function childCard(u, c) {
    return `
      <div class="card pad child-card">
        <div class="card-title">${esc(c.name)} <span class="muted small">${esc(c.name_kana)}</span></div>
        <div class="kv"><span>${c.email ? 'メールアドレス' : 'ログイン ID'}</span>${esc(c.email || c.login_id)}</div>
        <div class="kv"><span>所属</span>${esc(S.roleSummary(c))}</div>
        <div class="btn-row">
          <button class="btn-sub" data-action="child-name" data-id="${c.id}">名前を直す</button>
          ${S.canResetChildPassword(u, c) ? `<button class="btn-sub" data-action="child-pw" data-id="${c.id}">パスワードを設定し直す</button>` : ''}
        </div>
        ${c.email ? '<p class="muted small">メールアドレスのある子は、ログイン画面の「パスワードを忘れた方」から自分で再設定できます。</p>' : ''}
      </div>`
  }

  App.action('child-new', () => {
    const u = S.currentUser()
    if (!S.canCreateChild(u)) return UI.toast('子どものアカウントを作れるのは、保護者と会員です')
    const options = S.childAffiliations(u)
      .map(
        (id, i) =>
          `<label class="check"><input type="radio" name="department_id" value="${id == null ? '' : id}" ${i === 0 ? 'checked' : ''}> ${id == null ? '部門なし（クラブ会員）' : `${esc(S.department(id).name)}の生徒`}</label>`,
      )
      .join('')
    UI.modal({
      title: '子どものアカウントを作る',
      body: `<form class="form" data-form="child-new" novalidate>
        ${nameFields({ family_name: u.family_name, family_name_kana: u.family_name_kana, given_name: '', given_name_kana: '' })}
        <label class="field">ログイン ID<input name="login_id" maxlength="20" autocomplete="off" autocapitalize="off" inputmode="latin">${err('login_id')}
          <span class="muted small">4〜20 文字の半角の英字と数字だけ（記号は使えません）。子どもがログインするときに入れます</span></label>
        ${passwordFields().replace(/新しいパスワード/g, 'パスワード')}
        <div class="field"><span class="field-label">所属</span>${options}${err('department_id')}
          <span class="muted small">保護者として所属している部門か、部門なしから 1 つ選びます</span></div>
        <div class="form-actions"><button type="button" class="btn-sub" data-modal="close">キャンセル</button><button class="btn-main" type="submit">作る</button></div></form>`,
    })
  })
  App.action('submit:child-new', (f) => {
    const dept = f.querySelector('input[name="department_id"]:checked')
    const res = S.createChild(S.currentUser(), {
      ...nameValues(f),
      login_id: f.login_id.value,
      password: f.password.value,
      confirm: f.confirm.value,
      department_id: dept && dept.value ? Number(dept.value) : null,
    })
    if (res.error === 'FORBIDDEN')
      return UI.toast('子どものアカウントを作れるのは、保護者と会員です')
    if (res.error) return showErrors(f, res.fields)
    UI.closeModal()
    App.render()
    // パスワードは画面に出さない（account.md UC-ACC-03）
    UI.dialog({
      title: 'アカウントを作りました',
      body: `<p>${esc(res.child.name)}さんのログイン ID は <strong>${esc(res.child.login_id)}</strong> です。</p><p>子どもに伝えてください。ログインは、ログイン ID と、決めたパスワードで行います。</p>`,
      ok: 'OK',
      cancel: false,
    })
  })

  const myChild = (id) => {
    const u = S.currentUser()
    const c = S.user(Number(id))
    return S.isMyChild(u, c) ? c : null
  }
  App.action('child-name', (el) => {
    const c = myChild(el.dataset.id)
    if (!c) return UI.toast('見つかりません')
    UI.modal({
      title: `${c.name}さんの名前を直す`,
      body: `<form class="form" data-form="child-name" data-id="${c.id}" novalidate>${nameFields(c)}
        <div class="form-actions"><button type="button" class="btn-sub" data-modal="close">キャンセル</button><button class="btn-main" type="submit">保存</button></div></form>`,
    })
  })
  App.action('submit:child-name', (f) => {
    const res = S.updateChildName(S.currentUser(), S.user(Number(f.dataset.id)), nameValues(f))
    if (res.error === 'NOT_FOUND') return UI.toast('見つかりません')
    if (res.error) return showErrors(f, res.fields)
    UI.closeModal()
    UI.toast('保存しました')
    App.render()
  })
  App.action('child-pw', (el) => {
    const c = myChild(el.dataset.id)
    if (!c) return UI.toast('見つかりません')
    UI.modal({
      title: `${c.name}さんのパスワードを設定し直す`,
      body: `<form class="form" data-form="child-pw" data-id="${c.id}" novalidate>
        <p class="muted small">ログイン ID：${esc(c.login_id)}</p>
        ${passwordFields()}
        <div class="notice small">この子はすべての端末でログインが切れます。新しいパスワードは、子どもに伝えてください。</div>
        <div class="form-actions"><button type="button" class="btn-sub" data-modal="close">キャンセル</button><button class="btn-main" type="submit">設定し直す</button></div></form>`,
    })
  })
  App.action('submit:child-pw', (f) => {
    const res = S.resetChildPassword(S.currentUser(), S.user(Number(f.dataset.id)), {
      password: f.password.value,
      confirm: f.confirm.value,
    })
    if (res.error === 'NOT_FOUND' || res.error === 'FORBIDDEN')
      return UI.toast('このお子さんのパスワードは設定し直せません')
    if (res.error) return showErrors(f, res.fields)
    UI.closeModal()
    UI.toast('パスワードを設定し直しました')
  })

  // ---- SCR-42 通知の一覧 ----
  App.route('/notifications', {
    title: '通知',
    back: true,
    actions: (ctx) =>
      S.unreadNotificationCount(ctx.user)
        ? '<button class="btn-sub btn-small" data-action="ntf-read-all">すべて既読にする</button>'
        : '',
    render: (ctx) => {
      const list = S.myNotifications(ctx.user, ctx.now)
      if (!list.length) return '<div class="empty"><p>通知はありません</p></div>'
      const T = S.NOTIFICATION_TYPES
      return `
        <div class="ntf-list">
          ${list
            .map(
              (n) => `
            <button class="ntf-row ${n.read_at ? '' : 'unread-row'}" data-action="ntf-open" data-id="${n.id}">
              <span class="ntf-icon" aria-hidden="true">${icon(T[n.type].icon)}</span>
              <span class="ntf-main">
                <span class="ntf-title">${n.read_at ? '' : '<span class="unread-dot" aria-label="未読">●</span> '}${n.is_urgent ? '<span class="badge badge-urgent">緊急</span> ' : ''}${esc(n.title)}</span>
                ${n.body ? `<span class="ntf-body">${esc(n.body)}</span>` : ''}
                <span class="ntf-time">${esc(T[n.type].label)}・${esc(relDay(n.created_at, ctx.now))}</span>
              </span>
            </button>`,
            )
            .join('')}
        </div>
        <p class="muted small">「すべて既読にする」を押すと、通知の連絡も既読になります。90 日より前の通知は残りません。メール・Web Push を止めている種類の通知も、ここには入ります。</p>`
    },
  })
  App.action('ntf-open', (el) => {
    const n = S.readNotification(S.currentUser(), Number(el.dataset.id))
    if (!n) return App.render()
    App.go(`#${n.link}`)
  })
  App.action('ntf-read-all', () => {
    const n = S.readAllNotifications(S.currentUser())
    UI.toast(`${n} 件を既読にしました`)
    App.render()
  })
})(window)
