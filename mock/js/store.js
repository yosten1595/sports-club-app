/*
 * データの保存と、よく使う問い合わせ（サーバーと DB の代わり）
 * - データは localStorage に残す。「デモのデータを最初に戻す」で作り直す。
 * - 日がたって開いたときは、データの日時を同じ日数だけずらす（「今日の予定」がいつ開いても今日にあるように）。
 * - 見られる範囲の判断（canSee* / visible*）はここに集める。本番ではサーバーと RLS が行う。
 */
;(function (root) {
  'use strict'

  const { startOfDay, addDays, DAY } = root.U
  const KEY = 'sports-club-mock-v10' // データの形を変えたら番号を上げる（古いデータは作り直す）
  const SESSION_KEY = 'sports-club-mock-session'
  const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/
  const DATE = /^\d{4}-\d{2}-\d{2}$/

  let state = null
  const builders = [] // データを作った直後に動かすもの（ほかの store-*.js が足す。例：ダミーの通知）
  /** onBuild(fn)：fn(db, now) をデータを作った直後に動かす。Store の関数を使える */
  const onBuild = (fn) => builders.push(fn)

  function load() {
    const now = new Date()
    try {
      state = JSON.parse(localStorage.getItem(KEY))
    } catch {
      state = null
    }
    if (!state || !state.db) {
      state = { seededDay: startOfDay(now).toISOString(), db: root.MockData.build(now) }
      for (const fn of builders) fn(state.db, now)
      save()
      return
    }
    const days = Math.round((startOfDay(now) - new Date(state.seededDay)) / DAY)
    if (days !== 0) {
      shiftDates(state.db, days)
      state.seededDay = startOfDay(now).toISOString()
      save()
    }
  }

  function shiftDates(value, days) {
    if (Array.isArray(value)) {
      value.forEach((v, i) => {
        if (typeof v === 'string') value[i] = shiftOne(v, days)
        else if (v && typeof v === 'object') shiftDates(v, days)
      })
      return
    }
    for (const k of Object.keys(value)) {
      const v = value[k]
      if (typeof v === 'string') value[k] = shiftOne(v, days)
      else if (v && typeof v === 'object') shiftDates(v, days)
    }
  }
  function shiftOne(s, days) {
    if (ISO.test(s)) return new Date(new Date(s).getTime() + days * DAY).toISOString()
    if (DATE.test(s)) return root.MockData.dateOnly(addDays(new Date(`${s}T00:00:00`), days))
    return s
  }

  function save() {
    localStorage.setItem(KEY, JSON.stringify(state))
  }

  function reset() {
    localStorage.removeItem(KEY)
    load()
  }

  // 別のタブで変えたら、このタブのデータも新しくする（事務局がグループから外した、などが開いている画面に届くように）
  window.addEventListener('storage', (e) => {
    if (e.key === KEY && e.newValue) state = JSON.parse(e.newValue)
  })

  const db = () => state.db

  // ---- ログイン ----
  function currentUser() {
    const id = Number(localStorage.getItem(SESSION_KEY))
    return id ? user(id) : null
  }
  function setSession(userId) {
    if (userId) localStorage.setItem(SESSION_KEY, String(userId))
    else localStorage.removeItem(SESSION_KEY)
  }
  /** @ を含めばメールアドレス、含まなければログイン ID（SCR-01） */
  function findLogin(idText) {
    const t = String(idText || '')
      .trim()
      .toLowerCase()
    if (!t) return null
    const field = t.includes('@') ? 'email' : 'login_id'
    return db().users.find((u) => !u.deleted_at && u[field] && u[field].toLowerCase() === t) || null
  }

  // ---- 人と所属 ----
  const user = (id) => db().users.find((u) => u.id === id) || null
  const department = (id) => db().departments.find((d) => d.id === id) || null
  const activeDepartments = () =>
    db()
      .departments.filter((d) => !d.closed_at)
      .sort((a, b) => a.id - b.id)
  const place = (id) => db().places.find((p) => p.id === id) || null

  function memberships(userId) {
    return db().memberships.filter((m) => {
      if (m.user_id !== userId) return false
      if (m.department_id == null) return true
      const d = department(m.department_id)
      return d && !d.closed_at // 閉鎖した部門の所属は、ないものとして扱う
    })
  }
  const hasRole = (u, role, deptId) =>
    memberships(u.id).some(
      (m) => m.role === role && (deptId === undefined || m.department_id === deptId),
    )
  const isOffice = (u) => hasRole(u, 'OFFICE')
  const children = (u) =>
    db()
      .guardian_students.filter((g) => g.guardian_id === u.id)
      .map((g) => user(g.student_id))
      .filter((c) => c && !c.deleted_at)
  const guardians = (u) =>
    db()
      .guardian_students.filter((g) => g.student_id === u.id)
      .map((g) => user(g.guardian_id))
      .filter(Boolean)
  /** 子どものアカウント：生徒のロールを持つ人と、保護者が作った子（要件 0.12） */
  const isChild = (u) => hasRole(u, 'STUDENT') || guardians(u).length > 0
  /** 部門ごとのロール（閉鎖していない部門だけ） */
  function deptRoles(u) {
    const map = new Map()
    for (const m of memberships(u.id)) {
      if (m.department_id == null) continue
      if (!map.has(m.department_id)) map.set(m.department_id, new Set())
      map.get(m.department_id).add(m.role)
    }
    return map
  }
  /** 見られる部門：事務局は全部門、ほかの人は自分が所属する部門 */
  function visibleDeptIds(u) {
    if (isOffice(u)) return activeDepartments().map((d) => d.id)
    return [...deptRoles(u).keys()].sort((a, b) => a - b)
  }
  /** 閉鎖した部門か（null はクラブ全体なので、閉鎖しない） */
  const isClosedDept = (deptId) => {
    const d = deptId == null ? null : department(deptId)
    return !!(d && d.closed_at)
  }
  /** 閉鎖した部門の記録を読めるか：事務局だけ（もと指導者にも見せない。calendar-contacts.md 5.8） */
  const canReadRecords = (u, deptId) => isOffice(u) && isClosedDept(deptId)
  /** 範囲の切り替えを出すか（部門に所属している人と事務局） */
  const showsScope = (u) => visibleDeptIds(u).length > 0

  /** 役割の名前（画面に出す説明） */
  function roleSummary(u) {
    const parts = []
    if (isOffice(u)) parts.push('事務局')
    for (const [deptId, roles] of deptRoles(u)) {
      const d = department(deptId)
      const label = { COACH: '指導者', GUARDIAN: '保護者', STUDENT: '生徒' }
      for (const r of ['COACH', 'GUARDIAN', 'STUDENT'])
        if (roles.has(r)) parts.push(`${d.short}の${label[r]}`)
    }
    if (!parts.length) parts.push(isChild(u) ? '部門なしの会員（子ども）' : '部門なしの会員')
    return parts.join('・')
  }

  /** デモの切り替えで使う大まかな種類 */
  function kind(u) {
    if (isOffice(u)) return 'office'
    if (hasRole(u, 'COACH')) return 'coach'
    if (isChild(u)) return 'child'
    if (hasRole(u, 'GUARDIAN')) return 'guardian'
    return 'member'
  }

  // ---- 範囲 ----
  /** URL の ?scope= を、その人が選べるものに直す（all / club / 部門の ID） */
  function normalizeScope(u, raw) {
    if (!showsScope(u)) return 'club'
    if (raw === 'club') return 'club'
    const id = Number(raw)
    if (id && visibleDeptIds(u).includes(id)) return String(id)
    return 'all'
  }
  /** ?scope= が、その人に見られない部門（ほかの部門・閉鎖した部門・ない部門）を指しているか */
  const isHiddenScope = (u, raw) =>
    /^\d+$/.test(String(raw ?? '')) && !visibleDeptIds(u).includes(Number(raw))
  /** その範囲で出す部門の ID（null はクラブ全体）。閉鎖した部門は、ID を指定したときだけ */
  function scopeDeptIds(u, scope) {
    if (scope === 'club') return [null]
    if (scope === 'all') return [null, ...visibleDeptIds(u)]
    return [Number(scope)]
  }

  // ---- 予定・出欠 ----
  const event = (id) => db().events.find((e) => e.id === id) || null
  const canSeeEvent = (u, ev) =>
    ev.department_id == null ||
    visibleDeptIds(u).includes(ev.department_id) ||
    canReadRecords(u, ev.department_id)
  function eventsBetween(u, scope, from, to) {
    const ids = scopeDeptIds(u, scope)
    return db()
      .events.filter((e) => ids.includes(e.department_id) && canSeeEvent(u, e))
      .filter((e) => new Date(e.starts_at) < to && new Date(e.ends_at) > from)
      .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))
  }
  const currentPlace = (ev) =>
    place(ev.place_mode === 'RAIN' && ev.place_rain_id ? ev.place_rain_id : ev.place_normal_id)

  /** 出欠の対象の人：部門の予定は今の生徒、全体の予定は在籍中の全員（attendance.md 5.1） */
  function attendanceTargets(ev) {
    if (ev.department_id == null) return db().users.filter((u) => !u.deleted_at)
    return db()
      .memberships.filter((m) => m.department_id === ev.department_id && m.role === 'STUDENT')
      .map((m) => user(m.user_id))
      .filter((x) => x && !x.deleted_at)
  }
  const attendance = (eventId, userId) =>
    db().attendances.find((a) => a.event_id === eventId && a.user_id === userId) || null
  function attendanceCounts(ev) {
    const c = { PRESENT: 0, ABSENT: 0, NONE: 0 }
    for (const t of attendanceTargets(ev)) {
      const a = attendance(ev.id, t.id)
      c[a && a.status ? a.status : 'NONE']++
    }
    return c
  }
  /** この人が答えられる人（自分・自分の子）。attendance.md 5.7 */
  function answerablePeople(u, ev) {
    if (!ev.attendance_required) return []
    if (ev.department_id == null) return [u, ...children(u)]
    const list = []
    if (hasRole(u, 'STUDENT', ev.department_id)) list.push(u)
    if (hasRole(u, 'GUARDIAN', ev.department_id)) {
      for (const c of children(u)) if (hasRole(c, 'STUDENT', ev.department_id)) list.push(c)
    }
    return list
  }
  /** 予定の集計を見られる人：事務局と、部門の予定ならその部門の指導者 */
  const canSeeCounts = (u, ev) =>
    isOffice(u) || (ev.department_id != null && hasRole(u, 'COACH', ev.department_id))
  /** 答えられるか：中止でなく、始まる前（期限の後も始まるまでは答えられる。attendance.md） */
  const canAnswer = (ev, now) => !ev.canceled_at && new Date(ev.starts_at) > (now || new Date())
  const afterDeadline = (ev, now) =>
    ev.attendance_deadline && new Date(ev.attendance_deadline) < (now || new Date())

  function answer(ev, personId, status, byUser) {
    let a = attendance(ev.id, personId)
    if (!a) {
      a = { id: db().attendances.length + 1, event_id: ev.id, user_id: personId }
      db().attendances.push(a)
    }
    a.status = status
    a.answered_by = byUser.id
    a.answered_at = new Date().toISOString()
    save()
    return a
  }

  // ---- 連絡 ----
  const announcement = (id) => db().announcements.find((a) => a.id === id) || null
  const recipientRows = (annId) =>
    db().announcement_recipients.filter((r) => r.announcement_id === annId)
  const myRecipient = (u, annId) =>
    db().announcement_recipients.find((r) => r.announcement_id === annId && r.user_id === u.id) ||
    null
  /**
   * 見られる連絡：全体連絡は全員、部門の連絡は今その部門の人と事務局（announcement.md 5.3）。
   * 閉鎖した部門の連絡は、事務局だけが記録として読める。
   * 参加者への連絡は、宛先の人・その部門の指導者・事務局だけ（欠席の子の家族には見せない）
   */
  function canSeeAnnouncement(u, a) {
    if (canReadRecords(u, a.department_id)) return true
    if (a.department_id != null && !visibleDeptIds(u).includes(a.department_id)) return false
    if (a.event_action !== 'PARTICIPANTS') return true
    if (isOffice(u) || myRecipient(u, a.id)) return true
    return a.department_id != null && hasRole(u, 'COACH', a.department_id)
  }
  /** 自分あての未読の連絡（範囲で絞る）。閉鎖した部門の連絡は数えない（「すべて」に入らないため） */
  function unreadAnnouncements(u, scope) {
    const ids = scopeDeptIds(u, scope || 'all')
    return db()
      .announcements.filter((a) => canSeeAnnouncement(u, a))
      .filter((a) => ids.includes(a.department_id))
      .filter((a) => {
        const r = myRecipient(u, a.id)
        return r && !r.read_at
      })
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  }
  function readStats(a) {
    // 今もその連絡を見られる宛先の人だけで数える（announcement.md 5.4）
    const rows = recipientRows(a.id).filter((r) => {
      const u = user(r.user_id)
      return u && !u.deleted_at && canSeeAnnouncement(u, a)
    })
    const read = rows.filter((r) => r.read_at).length
    return { read, total: rows.length, rate: rows.length ? read / rows.length : 1 }
  }

  root.Store = {
    load,
    onBuild,
    save,
    reset,
    db,
    currentUser,
    setSession,
    findLogin,
    user,
    department,
    activeDepartments,
    place,
    memberships,
    hasRole,
    isOffice,
    isChild,
    children,
    guardians,
    deptRoles,
    visibleDeptIds,
    isClosedDept,
    canReadRecords,
    isHiddenScope,
    showsScope,
    roleSummary,
    kind,
    normalizeScope,
    scopeDeptIds,
    event,
    canSeeEvent,
    eventsBetween,
    currentPlace,
    attendanceTargets,
    attendance,
    attendanceCounts,
    answerablePeople,
    canSeeCounts,
    canAnswer,
    afterDeadline,
    answer,
    announcement,
    recipientRows,
    myRecipient,
    canSeeAnnouncement,
    unreadAnnouncements,
    readStats,
  }
})(window)
