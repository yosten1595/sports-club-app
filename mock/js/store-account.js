/*
 * 自分のアカウント・子どものアカウント・パスワードの再設定の操作と決まり（6 つ目の 1 回目の PR）。Store に足す。
 * 決まり：account.md 2 章・5 章
 * 本番ではサーバーが確かめる決まり（子どもは自分の名前も変えられない など）も、ここで確かめる。
 */
;(function (root) {
  'use strict'

  const S = root.Store
  const { HOUR } = root.U

  const db = () => S.db()
  const nowIso = () => new Date().toISOString()
  const nextId = (rows) => rows.reduce((m, r) => Math.max(m, r.id || 0), 0) + 1

  // ---- 入力の決まり（account.md 5.1） ----
  /** カタカナをひらがなに直す（ふりがなはひらがなで持つ） */
  const toHiragana = (s) =>
    String(s || '').replace(/[\u30a1-\u30f6]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0x60),
    )
  const NAME_RE = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々ー・]{1,20}$/u
  const KANA_RE = /^[\p{Script=Hiragana}ー・]{1,20}$/u
  /** 名前（姓・名・せい・めい）を確かめて、保存する形にする。エラーは { 項目: メッセージ } */
  function checkName(f) {
    const v = {
      family_name: String(f.family_name || '').trim(),
      given_name: String(f.given_name || '').trim(),
      family_name_kana: toHiragana(String(f.family_name_kana || '').trim()),
      given_name_kana: toHiragana(String(f.given_name_kana || '').trim()),
    }
    const err = {}
    if (!NAME_RE.test(v.family_name))
      err.family_name = '姓は、漢字・ひらがな・カタカナで入力してください'
    if (!NAME_RE.test(v.given_name))
      err.given_name = '名は、漢字・ひらがな・カタカナで入力してください'
    if (!KANA_RE.test(v.family_name_kana) || !KANA_RE.test(v.given_name_kana))
      err.kana = 'ふりがなは、ひらがなで入力してください'
    return { v, err }
  }
  function applyName(p, v) {
    Object.assign(p, v, {
      name: `${v.family_name} ${v.given_name}`,
      name_kana: `${v.family_name_kana} ${v.given_name_kana}`,
    })
  }
  /** パスワード：8〜128 文字、半角の英数字と記号、英字と数字を 1 つ以上 */
  function passwordError(pw, confirm) {
    const p = String(pw || '')
    if (
      p.length < 8 ||
      p.length > 128 ||
      !/^[\x21-\x7e]+$/.test(p) ||
      !/[A-Za-z]/.test(p) ||
      !/\d/.test(p)
    )
      return { password: 'パスワードは 8 文字以上で、英字と数字を入れてください' }
    if (confirm !== undefined && confirm !== p) return { confirm: 'パスワードが一致しません' }
    return {}
  }
  /** 携帯番号：0 から始まる 10〜11 桁。ハイフンは取り除いて持つ */
  function checkPhone(phone, isPublic) {
    const n = String(phone || '').replace(/[-\s]/g, '')
    const err = {}
    if (n && !/^0\d{9,10}$/.test(n)) err.phone = '電話番号の形が正しくありません'
    if (isPublic && !n) err.phone_public = '載せるには携帯番号を入力してください'
    return { phone: n || null, err }
  }

  // ---- だれが何をできるか（account.md 2 章） ----
  /** 部門にも事務局にも所属しない大人（部門なしの会員） */
  const isMemberAdult = (u) => !S.isChild(u) && !S.isOffice(u) && S.deptRoles(u).size === 0
  /** 自分の名前を変えられる：子ども以外 */
  const canEditOwnName = (u) => !S.isChild(u)
  /** 携帯番号を登録して、連絡先に載せられる：事務局と指導者 */
  const canEditPhone = (u) => S.isOffice(u) || S.hasRole(u, 'COACH')
  /** 子どものアカウントを作れる：保護者（活動中の部門）と、部門なしの会員 */
  const canCreateChild = (u) => S.hasRole(u, 'GUARDIAN') || isMemberAdult(u)
  /** SCR-41 を出す：作れる人と、結び付いた子がいる人（事務局・指導者も） */
  const canSeeChildren = (u) => !S.isChild(u) && (canCreateChild(u) || S.children(u).length > 0)
  /** 自分の子（親子として結び付いている、在籍中の子） */
  const isMyChild = (u, c) => !!c && S.children(u).some((x) => x.id === c.id)
  /** 子のパスワードを設定し直せる：自分の子で、ログイン ID だけの子（メールアドレスのある子は自分で再設定する） */
  const canResetChildPassword = (u, c) => isMyChild(u, c) && !c.email
  /** 子の所属に選べるもの：自分が保護者として所属する活動中の部門（生徒として）と、部門なし（null）。会員は部門なしだけ */
  function childAffiliations(u) {
    const list = []
    for (const [deptId, roles] of S.deptRoles(u)) if (roles.has('GUARDIAN')) list.push(deptId)
    list.sort((a, b) => a - b)
    return [...list, null]
  }

  /** 権限変更の記録（追加だけ。organization.md 5.6。一覧の画面は 6 つ目の 2 回目の PR） */
  function logRole(o) {
    db().role_change_logs.push({
      id: nextId(db().role_change_logs),
      actor_id: o.actor ? o.actor.id : null,
      target_user_id: o.target.id,
      action: o.action,
      department_id: o.department_id === undefined ? null : o.department_id,
      role: o.role || null,
      related_user_id: o.related ? o.related.id : null,
      created_at: nowIso(),
    })
  }

  // ---- 自分の情報を変える（SCR-40） ----
  function updateOwnName(u, f) {
    if (!canEditOwnName(u)) return { error: 'FORBIDDEN' }
    const { v, err } = checkName(f)
    if (Object.keys(err).length) return { error: 'VALIDATION_ERROR', fields: err }
    applyName(u, v)
    S.save()
    return {}
  }
  function updatePhone(u, f) {
    if (!canEditPhone(u)) return { error: 'FORBIDDEN' }
    const { phone, err } = checkPhone(f.phone, f.phone_public)
    if (Object.keys(err).length) return { error: 'VALIDATION_ERROR', fields: err }
    u.phone = phone
    u.phone_public = !!f.phone_public && !!phone
    S.save()
    return {}
  }

  // ---- 子どものアカウント（SCR-41・account.md 5.7） ----
  /** ログイン ID：4〜20 文字の半角英数字。やめた人のものも含めて重複できない（小文字にそろえて比べる） */
  function loginIdError(id) {
    const t = String(id || '')
      .trim()
      .toLowerCase()
    if (!/^[a-z0-9]{4,20}$/.test(t))
      return 'ログイン ID は 4〜20 文字の半角英数字で入力してください'
    if (db().users.some((x) => x.login_id && x.login_id.toLowerCase() === t))
      return 'このログイン ID は使われています。ほかの ID にしてください'
    return null
  }
  function createChild(u, f) {
    if (!canCreateChild(u)) return { error: 'FORBIDDEN' }
    const { v, err } = checkName(f)
    const idErr = loginIdError(f.login_id)
    if (idErr) err.login_id = idErr
    Object.assign(err, passwordError(f.password, f.confirm))
    const deptId = f.department_id == null ? null : Number(f.department_id)
    if (!childAffiliations(u).includes(deptId)) err.department_id = '所属を選んでください'
    if (Object.keys(err).length) return { error: 'VALIDATION_ERROR', fields: err }
    const c = {
      id: nextId(db().users),
      email: null,
      login_id: String(f.login_id).trim().toLowerCase(),
      phone: null,
      phone_public: false,
      password: f.password, // モックなので平文（本番はハッシュ）
      created_at: nowIso(),
      deleted_at: null,
    }
    applyName(c, v)
    db().users.push(c)
    const addRole = (departmentId, role) => {
      db().memberships.push({
        id: nextId(db().memberships),
        user_id: c.id,
        department_id: departmentId,
        role,
        created_at: nowIso(),
      })
      // 生徒のロールを付けるのは、ロールを付けられるのは事務局だけ、という決まりのただ 1 つの例外（account.md 2 章）
      logRole({ actor: u, target: c, action: 'GRANT', department_id: departmentId, role })
    }
    addRole(null, 'CLUB_MEMBER')
    if (deptId != null) addRole(deptId, 'STUDENT')
    db().guardian_students.push({ guardian_id: u.id, student_id: c.id })
    logRole({ actor: u, target: c, action: 'LINK', related: u })
    S.save()
    return { child: c }
  }
  function updateChildName(u, c, f) {
    if (!isMyChild(u, c)) return { error: 'NOT_FOUND' } // ほかの人の子は 404
    const { v, err } = checkName(f)
    if (Object.keys(err).length) return { error: 'VALIDATION_ERROR', fields: err }
    applyName(c, v)
    S.save()
    return {}
  }
  /** 子のパスワードを設定し直す。その子のログインはすべての端末で切れる */
  function resetChildPassword(u, c, f) {
    if (!isMyChild(u, c)) return { error: 'NOT_FOUND' }
    if (!canResetChildPassword(u, c)) return { error: 'FORBIDDEN' }
    const err = passwordError(f.password, f.confirm)
    if (Object.keys(err).length) return { error: 'VALIDATION_ERROR', fields: err }
    c.password = f.password
    logRole({ actor: u, target: c, action: 'PASSWORD_RESET' })
    S.save()
    return {}
  }

  // ---- パスワードの再設定（SCR-03・account.md UC-ACC-05・5.5・5.6） ----
  // 頼んだ回数は、入力したメールアドレスごとに 1 時間に 3 回まで（登録の有無に関係なく数える）
  const requests = {}
  function requestReset(email) {
    const t = String(email || '')
      .trim()
      .toLowerCase()
    if (t && !t.includes('@')) return { error: 'LOGIN_ID' }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t) || t.length > 254)
      return { error: 'VALIDATION_ERROR' }
    const now = Date.now()
    requests[t] = (requests[t] || []).filter((x) => now - x < HOUR)
    if (requests[t].length >= 3)
      return { error: 'TOO_MANY', wait: Math.ceil((HOUR - (now - requests[t][0])) / 60000) }
    requests[t].push(now)
    const u = db().users.find((x) => !x.deleted_at && x.email && x.email.toLowerCase() === t)
    // 登録があってもなくても、同じ答えを返す。リンクはデモのために返す（本番はメールにだけ入る）
    if (!u) return { sent: true, demoToken: null }
    const token = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)
    db().password_resets.push({
      token, // 本番は DB にハッシュだけを持つ
      user_id: u.id,
      created_at: nowIso(),
      expires_at: new Date(now + HOUR).toISOString(),
      used_at: null,
    })
    S.save()
    return { sent: true, demoToken: token }
  }
  /** 使えるリンクか：あって、1 時間以内で、まだ使っていない。使えなければ null */
  function resetTarget(token) {
    const r = db().password_resets.find((x) => x.token === token)
    if (!r || r.used_at || new Date(r.expires_at) < new Date()) return null
    const u = S.user(r.user_id)
    return u && !u.deleted_at ? u : null
  }
  /** 新しいパスワードにする。その人のリンクは全部使えなくし、ログインはすべての端末で切る */
  function resetPassword(token, f) {
    const u = resetTarget(token)
    if (!u) return { error: 'INVALID_TOKEN' }
    const err = passwordError(f.password, f.confirm)
    if (Object.keys(err).length) return { error: 'VALIDATION_ERROR', fields: err }
    u.password = f.password
    for (const r of db().password_resets.filter((x) => x.user_id === u.id && !x.used_at))
      r.used_at = nowIso()
    const me = S.currentUser()
    if (me && me.id === u.id) S.setSession(null)
    S.save()
    return { user: u }
  }

  Object.assign(S, {
    toHiragana,
    checkName,
    passwordError,
    isMemberAdult,
    canEditOwnName,
    canEditPhone,
    canCreateChild,
    canSeeChildren,
    isMyChild,
    canResetChildPassword,
    childAffiliations,
    updateOwnName,
    updatePhone,
    loginIdError,
    createChild,
    updateChildName,
    resetChildPassword,
    requestReset,
    resetTarget,
    resetPassword,
  })
})(window)
