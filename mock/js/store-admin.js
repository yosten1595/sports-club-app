/*
 * 会員の管理（事務局）の操作と決まり（6 つ目の 2 回目の PR）。Store に足す。
 *   クラブと部門（SCR-51）・ユーザーの所属と親子（SCR-52・53）・招待と招待からの登録（SCR-54・02）・権限変更の記録（SCR-55）
 * 決まり：organization.md 2 章・5 章、account.md 5.2
 * どの操作も、できないときは API のエラーのコードと同じ名前で返す（{ error: 'LAST_OFFICE' } など）。
 * 本番ではサーバーが確かめる決まり（最後の事務局・生徒と大人のロール など）も、ここで確かめる。
 */
;(function (root) {
  'use strict'

  const S = root.Store
  const { DAY, HOUR, MIN, md, addDays, startOfDay, at } = root.U

  const db = () => S.db()
  const nowIso = () => new Date().toISOString()
  const nextId = (rows) => rows.reduce((m, r) => Math.max(m, r.id || 0), 0) + 1
  const ADULT_ROLES = ['OFFICE', 'COACH', 'GUARDIAN']
  const DEPT_ROLES = ['COACH', 'GUARDIAN', 'STUDENT']
  const ROLE_LABEL = {
    OFFICE: '事務局',
    CLUB_MEMBER: 'クラブ会員',
    COACH: '指導者',
    GUARDIAN: '保護者',
    STUDENT: '生徒',
  }
  const INVITE_DAYS = 7

  /** 権限変更の記録を 1 行足す（追加だけ。organization.md 5.6） */
  function logRole(o) {
    const row = {
      id: nextId(db().role_change_logs),
      actor_id: o.actor ? o.actor.id : null,
      target_user_id: o.target.id,
      action: o.action,
      department_id: o.department_id == null ? null : o.department_id,
      role: o.role || null,
      related_user_id: o.related ? o.related.id : null,
      name_before: o.before || null, // RENAME のときだけ
      name_after: o.after || null,
      created_at: o.at || nowIso(),
    }
    db().role_change_logs.push(row)
    return row
  }

  // ---- 人の状態 ----
  const activeUsers = () => db().users.filter((u) => !u.deleted_at)
  /** 所属の行（閉鎖した部門の分も含む。SCR-53 で外せるように） */
  const rawMemberships = (p) => db().memberships.filter((m) => m.user_id === p.id)
  /** 大人のロール（事務局・指導者・保護者）を 1 つでも持つか（閉鎖した部門の所属も数える） */
  const hasAdultRole = (p) => rawMemberships(p).some((m) => ADULT_ROLES.includes(m.role))
  const hasStudentRole = (p) => rawMemberships(p).some((m) => m.role === 'STUDENT')
  const officeUsers = () => activeUsers().filter((u) => S.isOffice(u))
  /** 部門なし：事務局でなく、活動中の部門に 1 つも所属しない在籍中の人 */
  const noDepartment = (p) => !p.deleted_at && !S.isOffice(p) && S.deptRoles(p).size === 0
  /** クラブ会員になった日（クラブ会員の所属の行の日付） */
  const memberSince = (p) => {
    const m = rawMemberships(p).find((x) => x.role === 'CLUB_MEMBER')
    return m ? m.created_at : null
  }
  /** 保護者になれる人：在籍中の大人のアカウント（ロールは問わない。organization.md 5.5） */
  const canBeGuardian = (p) => !!p && !p.deleted_at && !S.isChild(p)
  /** 子になれる人：在籍中で、大人のロールを持たない人 */
  const canBeChild = (p) => !!p && !p.deleted_at && !hasAdultRole(p)

  /**
   * この操作のあと、その人は子どものアカウントでなくなるか（生徒のロールを外す・親子を外す）
   * omit = { membershipId } か { guardianId }
   */
  function becomesAdult(p, omit) {
    if (!S.isChild(p)) return false
    const student = S.memberships(p.id).some(
      (m) => m.role === 'STUDENT' && m.id !== omit.membershipId,
    )
    const guardians = db().guardian_students.filter(
      (g) => g.student_id === p.id && g.guardian_id !== omit.guardianId,
    )
    return !student && guardians.length === 0
  }

  // ---- ユーザーの一覧（SCR-52） ----
  const normalize = (s) =>
    String(s || '')
      .replace(/[\s\u3000]/g, '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
  const matchName = (p, q) => {
    const key = normalize(q)
    return !key || normalize(p.name).includes(key) || normalize(p.name_kana).includes(key)
  }
  const byKana = (a, b) => a.name_kana.localeCompare(b.name_kana, 'ja')
  /**
   * f = { q, dept: ''|'none'|部門の ID, role: ''|OFFICE|COACH|GUARDIAN|STUDENT, status: ''|'former' }
   * 部門とロールを両方選んだときは、その部門でそのロールの人
   */
  function searchAdminUsers(f) {
    const former = f.status === 'former'
    const deptId = f.dept && f.dept !== 'none' ? Number(f.dept) : null
    return db()
      .users.filter((p) => (former ? !!p.deleted_at : !p.deleted_at))
      .filter((p) => matchName(p, f.q))
      .filter((p) => {
        if (former) return true
        if (f.dept === 'none' && !noDepartment(p)) return false
        if (deptId && !S.deptRoles(p).has(deptId)) return false
        if (!f.role) return true
        if (f.role === 'OFFICE') return S.isOffice(p)
        if (deptId) return S.deptRoles(p).get(deptId).has(f.role)
        return S.hasRole(p, f.role)
      })
      .sort(byKana)
  }
  /** 保護者・子・戻すときの保護者を選ぶ候補（入力中に出す。在籍中の人だけ、10 件まで） */
  function pickCandidates(q, kind, exclude = []) {
    if (!normalize(q)) return []
    const ok = kind === 'child' ? canBeChild : canBeGuardian
    return activeUsers()
      .filter((p) => ok(p) && !exclude.includes(p.id) && matchName(p, q))
      .sort(byKana)
      .slice(0, 10)
  }

  // ---- クラブと部門（SCR-51・organization.md 5.1・5.2） ----
  /** 電話番号：0 から始まる 10〜11 桁。ハイフンは取り除いて持つ。空なら null */
  function phoneValue(raw) {
    const n = String(raw || '').replace(/[-\s]/g, '')
    if (n && !/^0\d{9,10}$/.test(n)) return { error: '電話番号の形が正しくありません' }
    return { phone: n || null }
  }
  function updateClubPhone(u, raw) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    const v = phoneValue(raw)
    if (v.error) return { error: 'VALIDATION_ERROR', fields: { phone: v.error } }
    db().club_settings.representative_phone = v.phone
    S.save()
    return {}
  }
  /** 部門の人（活動中の部門なら今の所属、閉鎖した部門なら所属していた人）。在籍中の人だけ */
  const deptMembers = (d) =>
    [
      ...new Set(
        db()
          .memberships.filter((m) => m.department_id === d.id)
          .map((m) => m.user_id),
      ),
    ]
      .map((id) => S.user(id))
      .filter((p) => p && !p.deleted_at)
  function clubCounts() {
    const list = activeUsers()
    return { total: list.length, noDept: list.filter(noDepartment).length }
  }
  const sortedDepartments = (closed) =>
    db()
      .departments.filter((d) => (closed ? !!d.closed_at : !d.closed_at))
      .sort((a, b) => a.id - b.id) // 作った順（並び替えは将来）
  function checkDeptName(name, exceptId) {
    const t = String(name || '').trim()
    if (!t || Array.from(t).length > 30)
      return { error: '部門の名前を 30 文字以内で入力してください' }
    // 閉鎖した部門を含めて、同じ名前は作れない
    if (db().departments.some((d) => d.id !== exceptId && d.name === t))
      return { error: '同じ名前の部門があります', code: 'DEPARTMENT_NAME_TAKEN' }
    return { name: t }
  }
  const shortName = (name) => name.replace(/部門$/, '') || name
  function saveDepartment(u, f, existing) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    const fields = {}
    const n = checkDeptName(f.name, existing ? existing.id : null)
    if (n.error) fields.name = n.error
    const ph = phoneValue(f.phone)
    if (ph.error) fields.phone = ph.error
    if (Object.keys(fields).length) return { error: n.code || 'VALIDATION_ERROR', fields }
    if (existing) {
      Object.assign(existing, {
        name: n.name,
        short: shortName(n.name),
        representative_phone: ph.phone,
      })
      S.save()
      return { department: existing }
    }
    const d = {
      id: nextId(db().departments),
      name: n.name,
      short: shortName(n.name),
      representative_phone: ph.phone,
      sort_order: nextId(db().departments),
      closed_at: null,
      created_at: nowIso(),
    }
    db().departments.push(d)
    S.save()
    return { department: d }
  }
  /** 削除できない理由になる記録の件数（予定・連絡・質問・Q&A・所属・招待。organization.md 5.2） */
  function deptUsage(d) {
    const n = (rows) => rows.filter((r) => r.department_id === d.id).length
    return {
      events: n(db().events),
      announcements: n(db().announcements),
      questions: n(db().questions),
      faqs: n(db().faqs),
      memberships: n(db().memberships),
      invitations: n(db().invitations),
    }
  }
  const deptInUse = (d) => Object.values(deptUsage(d)).some((x) => x > 0)
  function deleteDepartment(u, d) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    if (deptInUse(d)) return { error: 'DEPARTMENT_IN_USE' }
    db().departments = db().departments.filter((x) => x.id !== d.id)
    S.save()
    return {}
  }
  /** 閉鎖したときに影響するもの（GET /api/departments/:id/close-preview） */
  function closePreview(d, now) {
    const members = deptMembers(d)
    const lonely = members.filter((p) => [...S.deptRoles(p).keys()].every((id) => id === d.id))
    const events = db().events.filter(
      (e) =>
        e.department_id === d.id && !e.canceled_at && new Date(e.starts_at) > (now || new Date()),
    )
    return { members, lonely, events }
  }
  const closeMessage = (d, now) =>
    `${d.name}は ${md(now || new Date())} で活動を終了しました。これまでありがとうございました。`
  /**
   * 閉鎖する：これからの予定を中止にし（予定ごとの通知は送らない）、閉鎖の連絡を所属している人に送る。
   * 宛先の人は閉鎖した部門の連絡を開けないので、通知に本文を入れて、押すとホームを開く（organization.md 5.2）
   */
  function closeDepartment(u, d, f) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    if (d.closed_at) return { error: 'DEPARTMENT_CLOSED' }
    const body = String(f.message || '').trim()
    if (!body || Array.from(body).length > 1000)
      return { error: 'VALIDATION_ERROR', fields: { message: '連絡の文を入力してください' } }
    if (String(f.confirmName || '').trim() !== d.name)
      return { error: 'VALIDATION_ERROR', fields: { confirm: '部門名が違います' } }
    const now = new Date()
    const { members, events } = closePreview(d, now)
    for (const e of events) e.canceled_at = now.toISOString()
    const a = {
      id: nextId(db().announcements),
      department_id: d.id,
      sender_id: u.id,
      event_id: null,
      event_action: null,
      title: `${d.name}の活動終了のお知らせ`,
      body,
      is_urgent: false,
      created_at: now.toISOString(),
      edited_at: null,
      renotify_count: 0,
      last_renotified_at: null,
    }
    db().announcements.push(a)
    const ids = members.map((p) => p.id).filter((id) => id !== u.id)
    for (const id of ids)
      db().announcement_recipients.push({ announcement_id: a.id, user_id: id, read_at: null })
    d.closed_at = now.toISOString()
    S.notify({
      type: 'ANNOUNCEMENT',
      key: `announcement:${a.id}`,
      userIds: ids,
      title: a.title,
      body, // 通知の本文に、連絡の文をそのまま入れる（ベルの一覧では初めの 100 文字）
      link: '/',
      noSave: true,
    })
    S.save()
    return { canceled: events.length, notified: ids.length }
  }
  function reopenDepartment(u, d) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    if (!d.closed_at) return { error: 'DEPARTMENT_ACTIVE' }
    d.closed_at = null // 中止にした予定は戻さない。通知も送らない
    S.save()
    return { members: deptMembers(d).length }
  }

  // ---- 所属（SCR-53・organization.md 5.3） ----
  /** その人に、その部門で付けられるロール（生徒と大人のロールは兼ねない） */
  function allowedDeptRoles(p, deptId) {
    const has = (role) =>
      rawMemberships(p).some((m) => m.department_id === deptId && m.role === role)
    return DEPT_ROLES.filter((role) => {
      if (has(role)) return false
      if (role === 'STUDENT') return !hasAdultRole(p)
      return !S.isChild(p) && !hasStudentRole(p)
    })
  }
  function addMembership(u, p, deptId, role) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    if (p.deleted_at) return { error: 'FORMER_MEMBER' }
    if (role === 'OFFICE') deptId = null
    else if (!DEPT_ROLES.includes(role)) return { error: 'VALIDATION_ERROR' }
    if (deptId != null) {
      const d = S.department(deptId)
      if (!d) return { error: 'VALIDATION_ERROR' }
      if (d.closed_at) return { error: 'DEPARTMENT_CLOSED' }
    }
    if (rawMemberships(p).some((m) => m.department_id === deptId && m.role === role))
      return { error: 'MEMBERSHIP_EXISTS' }
    if (role === 'STUDENT' && hasAdultRole(p)) return { error: 'ROLE_CONFLICT' }
    if (ADULT_ROLES.includes(role) && (S.isChild(p) || hasStudentRole(p)))
      return { error: 'ROLE_CONFLICT' }
    const m = {
      id: nextId(db().memberships),
      user_id: p.id,
      department_id: deptId,
      role,
      created_at: nowIso(),
    }
    db().memberships.push(m)
    logRole({ actor: u, target: p, action: 'GRANT', department_id: deptId, role })
    S.save()
    return { membership: m }
  }
  /** 外す前に確かめること：最後の事務局・子どもでなくなる・メールアドレスがない */
  function removeCheck(p, m) {
    if (m.role === 'CLUB_MEMBER') return { error: 'BAD_REQUEST' } // 「クラブをやめる」を使う
    if (m.role === 'OFFICE' && officeUsers().length <= 1) return { error: 'LAST_OFFICE' }
    if (m.role === 'STUDENT' && becomesAdult(p, { membershipId: m.id })) {
      if (!p.email) return { error: 'EMAIL_REQUIRED' }
      return { becomesAdult: true }
    }
    return {}
  }
  function removeMembership(u, p, m) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    const c = removeCheck(p, m)
    if (c.error) return c
    db().memberships = db().memberships.filter((x) => x.id !== m.id)
    logRole({ actor: u, target: p, action: 'REVOKE', department_id: m.department_id, role: m.role })
    S.save()
    return { selfOfficeRemoved: m.role === 'OFFICE' && p.id === u.id }
  }

  // ---- 親子（organization.md 5.5） ----
  function linkGuardian(u, child, guardian) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    if (!child || !guardian) return { error: 'VALIDATION_ERROR' }
    if (child.deleted_at || guardian.deleted_at) return { error: 'FORMER_MEMBER' }
    if (child.id === guardian.id) return { error: 'VALIDATION_ERROR' }
    if (S.isChild(guardian) || hasAdultRole(child)) return { error: 'ROLE_CONFLICT' }
    if (
      db().guardian_students.some((g) => g.guardian_id === guardian.id && g.student_id === child.id)
    )
      return { error: 'GUARDIAN_LINK_EXISTS' }
    db().guardian_students.push({ guardian_id: guardian.id, student_id: child.id })
    logRole({ actor: u, target: child, action: 'LINK', related: guardian })
    S.save()
    return {}
  }
  function unlinkCheck(child, guardian) {
    if (becomesAdult(child, { guardianId: guardian.id })) {
      if (!child.email) return { error: 'EMAIL_REQUIRED' }
      return { becomesAdult: true }
    }
    return {}
  }
  function unlinkGuardian(u, child, guardian) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    const c = unlinkCheck(child, guardian)
    if (c.error) return c
    db().guardian_students = db().guardian_students.filter(
      (g) => !(g.guardian_id === guardian.id && g.student_id === child.id),
    )
    logRole({ actor: u, target: child, action: 'UNLINK', related: guardian })
    S.save()
    return {}
  }

  // ---- 名前・子どものパスワードを直す（organization.md 5.5） ----
  const fullName = (p) => `${p.name}（${p.name_kana}）`
  /** 事務局が、在籍中の人（大人・子ども）の名前を直す。本人（子どもなら保護者にも）に知らせ、記録に残す */
  function renameByOffice(u, p, f) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    if (p.deleted_at) return { error: 'FORMER_MEMBER' }
    const { v, err } = S.checkName(f)
    if (Object.keys(err).length) return { error: 'VALIDATION_ERROR', fields: err }
    const before = fullName(p)
    Object.assign(p, v, {
      name: `${v.family_name} ${v.given_name}`,
      name_kana: `${v.family_name_kana} ${v.given_name_kana}`,
    })
    const after = fullName(p)
    if (after === before) return {} // 変わっていなければ、通知も記録も作らない
    const log = logRole({ actor: u, target: p, action: 'RENAME', before, after })
    const child = S.isChild(p)
    const key = `user-rename:${log.id}`
    const send = (people, title, how, link) =>
      S.notify({
        type: 'ACCOUNT',
        key,
        userIds: people.map((x) => x.id).filter((id) => id !== u.id),
        title,
        body: `${after}に直しました。違うときは、${how}。`,
        link,
        noSave: true,
      })
    send(
      [p],
      '事務局が名前を直しました',
      child ? '保護者か事務局に伝えてください' : '設定から直せます',
      '/settings',
    )
    if (child)
      send(
        S.guardians(p),
        `事務局が${p.name}さんの名前を直しました`,
        '設定から直せます',
        '/settings/children',
      )
    S.save()
    return { changed: true }
  }
  function resetPasswordByOffice(u, p, f) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    if (!S.isChild(p) || p.email || p.deleted_at) return { error: 'FORBIDDEN' }
    const err = S.passwordError(f.password, f.confirm)
    if (Object.keys(err).length) return { error: 'VALIDATION_ERROR', fields: err }
    p.password = f.password // その子は、すべての端末でログインが切れる
    logRole({ actor: u, target: p, action: 'PASSWORD_RESET' })
    S.save()
    return {}
  }

  // ---- クラブをやめる・戻す（organization.md 5.4） ----
  /** 入っているグループ（今のメンバーの行） */
  const myGroups = (p) =>
    db()
      .conversation_members.filter((r) => r.user_id === p.id && !r.left_at)
      .map((r) => ({ r, c: db().conversations.find((c) => c.id === r.conversation_id) }))
      .filter(({ c }) => c && c.type === 'GROUP' && !c.deleted_at)
  /**
   * 子ごとの最初の選び方と、「残す」を選べるか。
   * ほかに保護者がいれば「残す」、いなければ「一緒にやめる」。残すと子どもでなくなる子で、メールアドレスがなければ残せない
   */
  function leavePreview(p) {
    const kids = S.children(p).map((c) => {
      const others = db().guardian_students.filter(
        (g) => g.student_id === c.id && g.guardian_id !== p.id,
      ).length
      const adultIfStay = becomesAdult(c, { guardianId: p.id })
      return {
        child: c,
        choice: others > 0 ? 'stay' : 'leave',
        canStay: !adultIfStay || !!c.email,
        adultIfStay,
      }
    })
    return {
      deptCount: S.memberships(p.id).filter((m) => m.department_id != null).length,
      groupCount: myGroups(p).length,
      kids,
    }
  }
  function leaveOne(u, p, at) {
    for (const m of rawMemberships(p))
      logRole({
        actor: u,
        target: p,
        action: 'REVOKE',
        department_id: m.department_id,
        role: m.role,
        at,
      })
    db().memberships = db().memberships.filter((m) => m.user_id !== p.id)
    for (const g of db().guardian_students.filter(
      (x) => x.guardian_id === p.id || x.student_id === p.id,
    ))
      logRole({
        actor: u,
        target: S.user(g.student_id),
        action: 'UNLINK',
        related: S.user(g.guardian_id),
        at,
      })
    db().guardian_students = db().guardian_students.filter(
      (x) => x.guardian_id !== p.id && x.student_id !== p.id,
    )
    // グループから外し、グループごとにお知らせを入れる（やめたことは書かない。message.md 5.6）
    for (const { r, c } of myGroups(p)) {
      r.left_at = at
      db().messages.push({
        id: nextId(db().messages),
        conversation_id: c.id,
        sender_id: u.id,
        kind: 'MEMBER_REMOVED',
        body: `${p.name}さんがグループから外れました`,
        created_at: at,
        retracted_at: null,
        hidden_at: null,
      })
      c.last_message_at = at
    }
    p.deleted_at = at
    // Web Push の端末の登録を消す（notification.md 5.6）。ログインもすべての端末で切れる
    db().push_subscriptions = db().push_subscriptions.filter((s) => s.user_id !== p.id)
  }
  /** choices = { 子の ID: 'leave' | 'stay' }。今の子の一覧と合わなければ CONFLICT */
  function leaveClub(u, p, choices) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    if (p.deleted_at) return { error: 'FORMER_MEMBER' }
    if (S.isOffice(p) && officeUsers().length <= 1) return { error: 'LAST_OFFICE' }
    const pre = leavePreview(p)
    const keys = Object.keys(choices || {})
      .map(Number)
      .sort()
    const ids = pre.kids.map((k) => k.child.id).sort()
    if (keys.join() !== ids.join()) return { error: 'CONFLICT' }
    for (const k of pre.kids)
      if (choices[k.child.id] === 'stay' && !k.canStay) return { error: 'EMAIL_REQUIRED' }
    const at = nowIso()
    const left = [p]
    for (const k of pre.kids)
      if (choices[k.child.id] === 'leave') {
        leaveOne(u, k.child, at)
        left.push(k.child)
      }
    leaveOne(u, p, at) // 「残す」子は、この保護者との結び付きだけが消える
    const me = S.currentUser()
    if (me && left.some((x) => x.id === me.id)) S.setSession(null)
    S.save()
    return { left, self: left.some((x) => x.id === u.id) }
  }
  function rejoinClub(u, p, guardian) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    if (!p.deleted_at) return { error: 'ALREADY_MEMBER' }
    if (!p.email && !canBeGuardian(guardian))
      return { error: 'VALIDATION_ERROR', fields: { guardian: '結び付ける保護者を選んでください' } }
    p.deleted_at = null
    db().memberships.push({
      id: nextId(db().memberships),
      user_id: p.id,
      department_id: null,
      role: 'CLUB_MEMBER',
      created_at: nowIso(),
    })
    logRole({ actor: u, target: p, action: 'GRANT', role: 'CLUB_MEMBER' })
    if (!p.email) {
      db().guardian_students.push({ guardian_id: guardian.id, student_id: p.id })
      logRole({ actor: u, target: p, action: 'LINK', related: guardian })
    }
    S.save()
    return { mailed: !!p.email } // メールアドレスのある人には「クラブに戻りました」のメール
  }

  // ---- 招待（SCR-54・account.md 5.2） ----
  const token = () =>
    Math.random().toString(36).slice(2) +
    Math.random().toString(36).slice(2) +
    Date.now().toString(36)
  /** 状態：PENDING（未登録）・EXPIRED（期限切れ）・ACCEPTED（登録済み）・REVOKED（取り消し） */
  function invitationStatus(inv, now) {
    if (inv.accepted_at) return 'ACCEPTED'
    if (inv.revoked_at) return 'REVOKED'
    if (new Date(inv.expires_at) <= (now || new Date())) return 'EXPIRED'
    return 'PENDING'
  }
  const invitationOpen = (inv) => !inv.accepted_at && !inv.revoked_at
  const invitations = (status, now) =>
    db()
      .invitations.filter((inv) => !status || invitationStatus(inv, now) === status)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  const invitation = (id) => db().invitations.find((x) => x.id === id) || null
  /** 範囲とロールの組み合わせ：部門なしは「クラブ会員・事務局」、部門は「指導者・保護者・生徒」 */
  const inviteRoles = (deptId) => (deptId == null ? ['CLUB_MEMBER', 'OFFICE'] : DEPT_ROLES)
  /** 保護者を選べるのは、生徒か部門なしの子ども（クラブ会員）の招待だけ */
  const inviteTakesGuardian = (role) => role === 'STUDENT' || role === 'CLUB_MEMBER'
  function createInvitation(u, f) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    const email = String(f.email || '')
      .trim()
      .toLowerCase()
    const fields = {}
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254)
      fields.email = 'メールアドレスの形が正しくありません'
    const deptId =
      f.department_id == null || f.department_id === '' ? null : Number(f.department_id)
    const d = deptId == null ? null : S.department(deptId)
    if (deptId != null && !d) fields.department_id = '範囲を選んでください'
    if (!inviteRoles(deptId).includes(f.role)) fields.role = 'ロールを選んでください'
    const guardian = f.guardian_id ? S.user(Number(f.guardian_id)) : null
    if (guardian && (!inviteTakesGuardian(f.role) || !canBeGuardian(guardian)))
      fields.guardian = 'この招待には保護者を結び付けられません'
    // 文字を入れたまま候補を選んでいない（選んだつもりで、結び付かないまま登録されるのを防ぐ）
    if (f.guardian_unpicked) fields.picked = '候補から選んでください'
    if (Object.keys(fields).length) return { error: 'VALIDATION_ERROR', fields }
    if (d && d.closed_at) return { error: 'DEPARTMENT_CLOSED' }
    const same = db().users.find((x) => x.email && x.email.toLowerCase() === email)
    if (same) return { error: same.deleted_at ? 'FORMER_MEMBER' : 'ALREADY_REGISTERED', user: same }
    if (db().invitations.some((x) => x.email === email && invitationOpen(x)))
      return { error: 'INVITATION_EXISTS' }
    const now = new Date()
    const inv = {
      id: nextId(db().invitations),
      email,
      department_id: deptId,
      role: f.role,
      token: token(), // 本番は DB にハッシュだけを持つ
      guardian_id: guardian ? guardian.id : null,
      invited_by: u.id,
      sent_at: now.toISOString(), // プロトタイプでは、メールはいつも送れたことにする
      expires_at: new Date(now.getTime() + INVITE_DAYS * DAY).toISOString(),
      accepted_at: null,
      accepted_user_id: null,
      revoked_at: null,
      created_at: now.toISOString(),
    }
    db().invitations.push(inv)
    S.save()
    return { invitation: inv }
  }
  function resendInvitation(u, inv) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    if (!invitationOpen(inv)) return { error: 'INVITATION_CLOSED' }
    const d = inv.department_id == null ? null : S.department(inv.department_id)
    if (d && d.closed_at) return { error: 'DEPARTMENT_CLOSED' }
    const now = new Date()
    inv.token = token() // 前のリンクは使えなくなる
    inv.sent_at = now.toISOString()
    inv.expires_at = new Date(now.getTime() + INVITE_DAYS * DAY).toISOString()
    S.save()
    return { invitation: inv }
  }
  function revokeInvitation(u, inv) {
    if (!S.isOffice(u)) return { error: 'NOT_FOUND' }
    if (!invitationOpen(inv)) return { error: 'INVITATION_CLOSED' }
    inv.revoked_at = nowIso()
    S.save()
    return {}
  }
  /** 使える招待か：リンクがあって、未登録で、期限内で、部門が閉鎖していない。使えなければ null */
  function inviteTarget(t) {
    const inv = db().invitations.find((x) => x.token === t)
    if (!inv || invitationStatus(inv) !== 'PENDING') return null
    const d = inv.department_id == null ? null : S.department(inv.department_id)
    if (d && d.closed_at) return null
    if (db().users.some((x) => x.email && x.email.toLowerCase() === inv.email)) return null
    return inv
  }
  /** 「サッカー部門の保護者」「クラブ会員（部門なし）」「事務局」 */
  function inviteLabel(inv) {
    if (inv.department_id == null)
      return inv.role === 'OFFICE' ? '事務局' : 'クラブ会員（部門なし）'
    const d = S.department(inv.department_id)
    return `${d ? d.name : '（削除した部門）'}の${ROLE_LABEL[inv.role]}`
  }
  /** 招待から登録する。クラブ会員と招待時のロールを付け、ログインした状態にする（account.md UC-ACC-02） */
  function acceptInvitation(t, f) {
    const inv = inviteTarget(t)
    if (!inv) return { error: 'INVALID_TOKEN' }
    const { v, err } = S.checkName(f)
    Object.assign(err, S.passwordError(f.password, f.confirm))
    if (Object.keys(err).length) return { error: 'VALIDATION_ERROR', fields: err }
    const actor = inv.invited_by ? S.user(inv.invited_by) : null
    const p = {
      id: nextId(db().users),
      email: inv.email,
      login_id: null,
      phone: null,
      phone_public: false,
      password: f.password, // モックなので平文（本番はハッシュ）
      created_at: nowIso(),
      deleted_at: null,
    }
    Object.assign(p, v, {
      name: `${v.family_name} ${v.given_name}`,
      name_kana: `${v.family_name_kana} ${v.given_name_kana}`,
    })
    db().users.push(p)
    const grant = (departmentId, role) => {
      db().memberships.push({
        id: nextId(db().memberships),
        user_id: p.id,
        department_id: departmentId,
        role,
        created_at: nowIso(),
      })
      logRole({ actor, target: p, action: 'GRANT', department_id: departmentId, role })
    }
    grant(null, 'CLUB_MEMBER')
    if (inv.role !== 'CLUB_MEMBER') grant(inv.department_id, inv.role)
    // 登録までに保護者がやめていたら、結び付けずに登録する
    const g = inv.guardian_id ? S.user(inv.guardian_id) : null
    if (g && canBeGuardian(g)) {
      db().guardian_students.push({ guardian_id: g.id, student_id: p.id })
      logRole({ actor, target: p, action: 'LINK', related: g })
    }
    inv.accepted_at = nowIso()
    inv.accepted_user_id = p.id
    S.setSession(p.id)
    S.save()
    return { user: p }
  }

  // ---- 権限変更の記録（SCR-55） ----
  const roleLogs = (userId) =>
    db()
      .role_change_logs.filter(
        (l) => !userId || l.target_user_id === userId || l.related_user_id === userId,
      )
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id)
  /** 範囲とロールの言い方：「サッカー部門の指導者」「事務局」「クラブ会員」 */
  function roleText(departmentId, role) {
    if (departmentId == null) return ROLE_LABEL[role] || role
    const d = S.department(departmentId)
    return `${d ? d.name : '（削除した部門）'}の${ROLE_LABEL[role] || role}`
  }

  // ---- ダミーデータ：閉鎖した部門・招待・権限変更の記録の過去分 ----
  S.onBuild((d, now) => {
    const ago = (ms) => new Date(now.getTime() - ms).toISOString()
    const today = startOfDay(now)
    const user = (id) => d.users.find((x) => x.id === id)
    const office1 = user(d.demo.office)
    const office2 = d.users.find((x) => x.email === 'office2@example.com')
    const rolesOf = (p) => d.memberships.filter((m) => m.user_id === p.id)
    const guardiansOf = (id) =>
      d.guardian_students.filter((g) => g.student_id === id).map((g) => g.guardian_id)
    const demoIds = new Set(Object.values(d.demo))
    const logs = []
    const log = (o) => logs.push(o)
    d.invitations = d.invitations || []

    // 閉鎖した部門（卓球部門。9 か月ほど前に閉鎖）。所属の行は残す（再開すると、また使える）
    const closedAt = new Date(at(addDays(today, -270), 18, 0))
    const tt = {
      id: d.departments.length + 1,
      name: '卓球部門',
      short: '卓球',
      representative_phone: '09010000004',
      sort_order: d.departments.length + 1,
      closed_at: closedAt.toISOString(),
    }
    d.departments.push(tt)
    let mId = d.memberships.reduce((m, r) => Math.max(m, r.id), 0) + 1
    const addM = (p, role, daysAgo) => {
      d.memberships.push({
        id: mId++,
        user_id: p.id,
        department_id: tt.id,
        role,
        created_at: ago(daysAgo * DAY),
      })
      log({
        actor: office1,
        target: p,
        action: 'GRANT',
        department_id: tt.id,
        role,
        at: ago(daysAgo * DAY),
      })
    }
    // 指導者だった人：今は部門なしの会員（子どものいない大人）
    const coachT = d.users.find(
      (p) =>
        !demoIds.has(p.id) &&
        p.email &&
        rolesOf(p).length === 1 &&
        !d.guardian_students.some((g) => g.guardian_id === p.id || g.student_id === p.id),
    )
    addM(coachT, 'COACH', 400)
    // 生徒だった子 2 人（サッカー・陸上にも所属）と、その保護者
    const pickStudent = (deptId) =>
      d.memberships
        .filter((m) => m.department_id === deptId && m.role === 'STUDENT')
        .map((m) => user(m.user_id))
        .find((c) => !demoIds.has(c.id) && guardiansOf(c.id).every((g) => !demoIds.has(g)))
    for (const c of [pickStudent(1), pickStudent(3)]) {
      addM(c, 'STUDENT', 380)
      for (const g of guardiansOf(c.id)) addM(user(g), 'GUARDIAN', 380)
    }
    const studentsT = d.memberships
      .filter((m) => m.department_id === tt.id && m.role === 'STUDENT')
      .map((m) => m.user_id)
    // 過去の練習（閉鎖までの 8 週）と、閉鎖のときに中止にした予定（閉鎖の後の 2 回）
    let evId = d.events.reduce((m, r) => Math.max(m, r.id), 0) + 1
    for (let w = -8; w <= 1; w++) {
      const day = addDays(startOfDay(closedAt), w * 7 + 2)
      d.events.push({
        id: evId++,
        department_id: tt.id,
        title: '練習',
        starts_at: at(day, 18, 0),
        ends_at: at(day, 19, 30),
        place_normal_id: 6,
        place_rain_id: null,
        place_mode: 'NORMAL',
        place_switched_at: null,
        attendance_required: true,
        attendance_deadline: null,
        created_by: coachT.id,
        created_at: ago(300 * DAY),
        canceled_at: w > 0 || day > closedAt ? closedAt.toISOString() : null,
        note: null,
      })
      // 行った練習の出欠：1 人目は出席、2 人目は 3 回に 1 回欠席
      if (day < closedAt)
        studentsT.forEach((id, i) =>
          d.attendances.push({
            id: d.attendances.reduce((m, r) => Math.max(m, r.id), 0) + 1,
            event_id: evId - 1,
            user_id: id,
            status: i === 1 && w % 3 === 0 ? 'ABSENT' : 'PRESENT',
            memo: null,
            answered_by: guardiansOf(id)[0] || id,
            answered_at: at(addDays(day, -1), 20, 0),
          }),
        )
    }
    // 過去の連絡と、閉鎖の連絡
    let aId = d.announcements.reduce((m, r) => Math.max(m, r.id), 0) + 1
    const members = [
      ...new Set(d.memberships.filter((m) => m.department_id === tt.id).map((m) => m.user_id)),
    ]
    const addA = (sender, title, body, at) => {
      const a = {
        id: aId++,
        department_id: tt.id,
        sender_id: sender.id,
        event_id: null,
        event_action: null,
        title,
        body,
        is_urgent: false,
        created_at: at,
        edited_at: null,
        renotify_count: 0,
        last_renotified_at: null,
      }
      d.announcements.push(a)
      for (const id of members.filter((x) => x !== sender.id))
        d.announcement_recipients.push({ announcement_id: a.id, user_id: id, read_at: at })
    }
    addA(
      coachT,
      '卓球台の片付けについて',
      '練習の後は、全員で卓球台を倉庫に戻してください。',
      ago(300 * DAY),
    )
    addA(
      office1,
      '卓球部門の活動終了のお知らせ',
      `卓球部門は ${md(closedAt)} で活動を終了しました。これまでありがとうございました。`,
      closedAt.toISOString(),
    )
    // 過去の質問（解決したもの・答えないまま閉鎖したもの）と、解決した質問から作った Q&A
    const askQ = (asker, posts, resolved) => {
      const nextOf = (rows) => rows.reduce((m, r) => Math.max(m, r.id), 0) + 1
      const last = posts[posts.length - 1]
      const answer = posts.find(([by]) => by.id !== asker.id)
      const q = {
        id: nextOf(d.questions),
        department_id: tt.id,
        asked_by: asker.id,
        status: resolved ? 'RESOLVED' : 'OPEN',
        last_post_side: last[0].id === asker.id ? 'ASKER' : 'ANSWERER',
        last_posted_at: last[2],
        first_answered_at: answer ? answer[2] : null,
        resolved_by: resolved ? asker.id : null,
        resolved_at: resolved ? last[2] : null,
        withdrawn_at: null,
        created_at: posts[0][2],
      }
      d.questions.push(q)
      for (const [by, body, when] of posts)
        d.question_posts.push({
          id: nextOf(d.question_posts),
          question_id: q.id,
          author_id: by.id,
          side: by.id === asker.id ? 'ASKER' : 'ANSWERER',
          body,
          created_at: when,
          edited_at: null,
        })
      return q
    }
    const askerT = user(guardiansOf(studentsT[0])[0])
    const racketQ = askQ(
      askerT,
      [
        [askerT, 'ラケットは自分で用意しますか？', ago(310 * DAY)],
        [coachT, '最初はクラブのラケットを貸し出します。', ago(309 * DAY)],
        [askerT, 'ありがとうございます。助かります。', ago(309 * DAY - 2 * 60 * 60 * 1000)],
      ],
      true,
    )
    askQ(askerT, [[askerT, '来月の大会の申し込みは、いつまでですか？', ago(272 * DAY)]], false)
    d.faqs.push({
      id: d.faqs.reduce((m, r) => Math.max(m, r.id), 0) + 1,
      department_id: tt.id,
      source_question_id: racketQ.id,
      question: 'ラケットは自分で用意しますか？',
      answer: '最初はクラブのラケットを貸し出します。',
      published: true,
      sort_order: 0,
      created_by: coachT.id,
      created_at: ago(305 * DAY),
      updated_at: ago(305 * DAY),
    })

    // 招待 5 件：未登録・メールを送れなかった・期限切れ・登録済み・取り消し
    const soccerGuardian = d.memberships
      .filter((m) => m.department_id === 1 && m.role === 'GUARDIAN')
      .map((m) => user(m.user_id))
      .find((p) => !demoIds.has(p.id) && p.email && rolesOf(p).length === 2)
    const trackGuardian = d.memberships
      .filter((m) => m.department_id === 3 && m.role === 'GUARDIAN')
      .map((m) => user(m.user_id))
      .find((p) => !demoIds.has(p.id))
    let invId = 1
    const invite = (o) => {
      const created = ago(o.daysAgo * DAY)
      d.invitations.push({
        id: invId++,
        email: o.email,
        department_id: o.dept,
        role: o.role,
        token: `demo-invite-${invId}`,
        guardian_id: o.guardian ? o.guardian.id : null,
        invited_by: (o.by || office1).id,
        sent_at: o.failed ? null : created,
        expires_at: new Date(new Date(created).getTime() + INVITE_DAYS * DAY).toISOString(),
        accepted_at: o.acceptedDaysAgo != null ? ago(o.acceptedDaysAgo * DAY) : null,
        accepted_user_id: o.acceptedUser ? o.acceptedUser.id : null,
        revoked_at: o.revokedDaysAgo != null ? ago(o.revokedDaysAgo * DAY) : null,
        created_at: created,
      })
    }
    invite({
      email: soccerGuardian.email,
      dept: 1,
      role: 'GUARDIAN',
      daysAgo: 40,
      acceptedDaysAgo: 39,
      acceptedUser: soccerGuardian,
    })
    invite({ email: 'ogawa.r@example.com', dept: 2, role: 'COACH', daysAgo: 10, by: office2 })
    invite({
      email: 'mori.a@example.com',
      dept: null,
      role: 'CLUB_MEMBER',
      daysAgo: 8,
      revokedDaysAgo: 6,
    })
    invite({ email: 'kimura.k@example.com', dept: 1, role: 'GUARDIAN', daysAgo: 2 })
    invite({
      email: 'ishii.t@exmple.com',
      dept: 3,
      role: 'STUDENT',
      daysAgo: 1,
      failed: true,
      guardian: trackGuardian,
    })

    // 権限変更の記録の過去分：今の所属・親子を付けた記録（招待からの登録・事務局の操作・子の作成）
    for (const p of d.users) {
      const base = new Date(p.created_at).getTime()
      const when = (h) => new Date(Math.min(base + h * HOUR, now.getTime() - DAY)).toISOString()
      const kids = d.guardian_students.filter((g) => g.student_id === p.id)
      // 保護者が作った子（ログイン ID だけで部門なし、または保護者が作った生徒）は、保護者が操作した人
      const madeBy = !p.email && kids.length ? user(kids[0].guardian_id) : null
      const actor = madeBy || (p.id % 3 === 0 ? office2 : office1)
      const first = p.id === office1.id ? null : actor // 最初の事務局は、サーバーを管理する人のコマンドで招待した
      for (const m of rolesOf(p).filter((x) => x.department_id !== tt.id))
        log({
          actor: first,
          target: p,
          action: 'GRANT',
          department_id: m.department_id,
          role: m.role,
          at: when(m.role === 'CLUB_MEMBER' ? 0 : 0.01),
        })
      for (const g of kids)
        log({
          actor: madeBy || actor,
          target: p,
          action: 'LINK',
          related: user(g.guardian_id),
          at: when(0.02),
        })
    }
    // クラブをやめた人（もとはサッカーの保護者）：所属の行を消し、やめたときの記録を残す
    for (const p of d.users.filter((x) => x.deleted_at)) {
      const left = p.deleted_at
      log({
        actor: office1,
        target: p,
        action: 'GRANT',
        department_id: 1,
        role: 'GUARDIAN',
        at: new Date(new Date(p.created_at).getTime() + HOUR).toISOString(),
      })
      for (const m of rolesOf(p))
        log({
          actor: office1,
          target: p,
          action: 'REVOKE',
          department_id: m.department_id,
          role: m.role,
          at: left,
        })
      log({
        actor: office1,
        target: p,
        action: 'REVOKE',
        department_id: 1,
        role: 'GUARDIAN',
        at: left,
      })
      d.memberships = d.memberships.filter((m) => m.user_id !== p.id)
    }
    // 最近の操作：事務局がログイン ID だけの子のパスワードを設定し直した・指導者を足した
    const kidNoGuardianHelp = d.users.find((p) => p.login_id && p.login_id.startsWith('kid'))
    log({
      actor: office2,
      target: kidNoGuardianHelp,
      action: 'PASSWORD_RESET',
      at: ago(3 * DAY + 2 * HOUR),
    })
    const coachRow = d.memberships.find((m) => m.role === 'COACH' && m.department_id === 2)
    log({
      actor: office1,
      target: user(coachRow.user_id),
      action: 'GRANT',
      department_id: 2,
      role: 'COACH',
      at: ago(12 * DAY + 30 * MIN),
    })

    logs.sort((a, b) => new Date(a.at) - new Date(b.at))
    for (const o of logs)
      d.role_change_logs.push({
        id: d.role_change_logs.length + 1,
        actor_id: o.actor ? o.actor.id : null,
        target_user_id: o.target.id,
        action: o.action,
        department_id: o.department_id == null ? null : o.department_id,
        role: o.role || null,
        related_user_id: o.related ? o.related.id : null,
        created_at: o.at,
      })
  })

  Object.assign(S, {
    ROLE_LABEL,
    activeUsers,
    rawMemberships,
    hasAdultRole,
    officeUsers,
    noDepartment,
    memberSince,
    canBeGuardian,
    canBeChild,
    becomesAdult,
    searchAdminUsers,
    pickCandidates,
    updateClubPhone,
    deptMembers,
    clubCounts,
    sortedDepartments,
    saveDepartment,
    deptUsage,
    deptInUse,
    deleteDepartment,
    closePreview,
    closeMessage,
    closeDepartment,
    reopenDepartment,
    allowedDeptRoles,
    addMembership,
    removeCheck,
    removeMembership,
    linkGuardian,
    unlinkCheck,
    unlinkGuardian,
    renameByOffice,
    resetPasswordByOffice,
    leavePreview,
    leaveClub,
    rejoinClub,
    invitationStatus,
    invitations,
    invitation,
    inviteRoles,
    inviteTakesGuardian,
    createInvitation,
    resendInvitation,
    revokeInvitation,
    inviteTarget,
    inviteLabel,
    acceptInvitation,
    roleLogs,
    roleText,
  })
})(window)
