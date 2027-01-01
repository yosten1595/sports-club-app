/*
 * 予定・出欠・施設・連絡先の操作（2 つ目の PR）。Store に足す。
 * 決まり：schedule.md 5 章、attendance.md 5 章、facility.md 5 章、calendar-contacts.md 5.9、organization.md 5.7
 * 本番ではサーバーが確かめる決まり（だれが変えられるか・終わった予定は変えられない など）も、ここで確かめる。
 */
;(function (root) {
  'use strict'

  const S = root.Store
  const { md, hm, startOfDay, addDays, DAY } = root.U
  const { dateOnly } = root.MockData

  const db = () => S.db()
  const nextId = (rows) => rows.reduce((m, r) => Math.max(m, r.id || 0), 0) + 1
  const nowIso = () => new Date().toISOString()

  // ---- 予定を変えられる人 ----
  const ended = (ev, now) => new Date(ev.ends_at) <= (now || new Date())
  /** 部門の予定はその部門の指導者と事務局、全体の予定は事務局だけ（schedule.md 2 章） */
  function canManageEvent(u, ev) {
    if (S.isOffice(u)) return true
    return ev.department_id != null && S.hasRole(u, 'COACH', ev.department_id)
  }
  /** 終わった予定と、閉鎖した部門の予定（記録）は変えられない */
  const canEditEvent = (u, ev, now) =>
    canManageEvent(u, ev) && !ended(ev, now) && !S.isClosedDept(ev.department_id)
  /** 予定を登録できる範囲（指導者は自分の部門、事務局は全体と全部門） */
  function creatableScopes(u) {
    const list = []
    if (S.isOffice(u)) {
      list.push(null, ...S.activeDepartments().map((d) => d.id))
    } else {
      for (const [deptId, roles] of S.deptRoles(u)) if (roles.has('COACH')) list.push(deptId)
    }
    return list
  }

  /** 連絡の宛先：部門なら部門の人（所属のある人）、全体なら会員全員。送った人は入れない */
  function recipientIds(departmentId, senderId) {
    const ids = departmentId
      ? [
          ...new Set(
            db()
              .memberships.filter((m) => m.department_id === departmentId)
              .map((m) => m.user_id),
          ),
        ]
      : db()
          .users.filter((u) => !u.deleted_at)
          .map((u) => u.id)
    return ids.filter((id) => id !== senderId && !S.user(id).deleted_at)
  }
  const audienceLabel = (departmentId) =>
    departmentId == null ? '会員全員' : `${S.department(departmentId).name}の全員`

  /**
   * 連絡を 1 つ作る（宛先は送った時点で固定する）。o.recipients があれば、その人たち（参加者への連絡）。
   * 宛先の人に通知も作る（o.notifyKey があれば、その操作の印で 1 人 1 通にまとめる）
   */
  function createAnnouncement(o) {
    const a = {
      id: nextId(db().announcements),
      department_id: o.department_id,
      sender_id: o.sender.id,
      event_id: o.event_id || null,
      event_action: o.event_action || null,
      title: o.title,
      body: o.body,
      is_urgent: !!o.is_urgent,
      created_at: nowIso(),
      edited_at: null,
      renotify_count: 0,
      last_renotified_at: null,
    }
    db().announcements.push(a)
    const ids = o.recipients || recipientIds(a.department_id, a.sender_id)
    for (const userId of ids) {
      db().announcement_recipients.push({ announcement_id: a.id, user_id: userId, read_at: null })
    }
    S.notifyAnnouncement(a, ids, o.notifyKey)
    return a
  }

  /** 題名の日付：始まりの日（日をまたぐ予定は「12/27(日)〜12/29(火)」） */
  function eventDateLabel(ev) {
    const multi = startOfDay(ev.starts_at).getTime() !== startOfDay(ev.ends_at).getTime()
    return multi ? `${md(ev.starts_at)}〜${md(ev.ends_at)}` : md(ev.starts_at)
  }
  const eventWhen = (ev) => {
    const multi = startOfDay(ev.starts_at).getTime() !== startOfDay(ev.ends_at).getTime()
    return multi
      ? `${md(ev.starts_at)} ${hm(ev.starts_at)}〜${md(ev.ends_at)} ${hm(ev.ends_at)}`
      : `${md(ev.starts_at)} ${hm(ev.starts_at)}〜${hm(ev.ends_at)}`
  }
  const placeText = (p) => (p ? `${p.name}（${p.address}）` : '（なし）')
  const withComment = (body, comment) => (comment ? `${body}\n\n${comment}` : body)

  // ---- 雨天時の切り替え・中止（schedule.md 5.5・5.8） ----
  function switchPlace(ev, mode, u, comment) {
    const before = S.currentPlace(ev)
    ev.place_mode = mode
    ev.place_switched_at = nowIso()
    const after = S.currentPlace(ev)
    const rain = mode === 'RAIN'
    const a = createAnnouncement({
      department_id: ev.department_id,
      sender: u,
      event_id: ev.id,
      event_action: mode,
      title: `${rain ? '雨天のため場所を変更します' : '場所を通常時に戻します'}：${eventDateLabel(ev)} ${ev.title}`,
      body: withComment(`前：${placeText(before)}\n後：${placeText(after)}`, comment),
    })
    S.save()
    return a
  }
  function cancelEvent(ev, u, comment) {
    ev.canceled_at = nowIso()
    const a = createAnnouncement({
      department_id: ev.department_id,
      sender: u,
      event_id: ev.id,
      event_action: 'CANCEL',
      title: `予定を中止します：${eventDateLabel(ev)} ${ev.title}`,
      body: withComment(`${eventWhen(ev)} ${ev.title}`, comment),
    })
    S.save()
    return a
  }
  function uncancelEvent(ev, u, comment) {
    ev.canceled_at = null
    const a = createAnnouncement({
      department_id: ev.department_id,
      sender: u,
      event_id: ev.id,
      event_action: 'UNCANCEL',
      title: `予定を行います：${eventDateLabel(ev)} ${ev.title}`,
      body: withComment(
        `中止を取り消しました。予定どおり行います。\n${eventWhen(ev)}\n場所：${placeText(S.currentPlace(ev))}`,
        comment,
      ),
    })
    S.save()
    return a
  }

  // ---- 登録・変更（schedule.md 5.1〜5.4） ----
  /** 回答期限：予定の始まりの日の N 日前の HH:MM */
  function deadlineFor(startDay, daysBefore, time) {
    const [h, m] = time.split(':').map(Number)
    const d = addDays(startOfDay(startDay), -daysBefore)
    d.setHours(h, m, 0, 0)
    return d.toISOString()
  }
  const atTime = (dayStr, time) => new Date(`${dayStr}T${time}:00`)

  /** 入力を確かめる。エラーは { 項目: メッセージ } */
  function validateEvent(f, u, existing) {
    const err = {}
    const now = new Date()
    if (!existing && !creatableScopes(u).includes(f.department_id))
      err.scope = '範囲を選んでください'
    if (!f.title || f.title.length > 50) err.title = '題名を 50 文字以内で入力してください'
    if (!f.dates.length) err.dates = '日付を選んでください'
    if (f.multiDay && f.dates.length > 1)
      err.dates = '日をまたぐ予定は、日付を 1 つだけ選んでください'
    if (f.dates.length > 31) err.dates = '日付は 31 個までです'
    if (!f.start || !f.end) err.time = '時刻を入れてください'
    if (f.multiDay) {
      if (!f.endDate) err.endDate = '終わりの日を選んでください'
      else if (f.dates[0]) {
        const span =
          (startOfDay(atTime(f.endDate, '00:00')) - startOfDay(atTime(f.dates[0], '00:00'))) / DAY
        if (span < 1) err.endDate = '終わりの日は始まりの日より後にしてください'
        else if (span > 13) err.endDate = '日をまたぐ予定は 14 日までです'
      }
    } else if (f.start && f.end && f.end <= f.start) {
      err.time = '終了の時刻は開始より後にしてください'
    }
    const startChanged =
      !existing ||
      f.dates[0] !== dateOnly(existing.starts_at) ||
      f.start !== hm2(existing.starts_at)
    // 登録では、どの日が合わないかを先に書く（まとめて登録で分かるように。schedule.md UC-SCH-01）
    const daysHead = (days) =>
      existing ? '' : `${days.map((d) => md(atTime(d, '00:00'))).join('・')}：`
    if (!err.dates && !err.time && startChanged) {
      const past = f.dates.filter((d) => atTime(d, f.start) <= now)
      const far = f.dates.filter((d) => atTime(d, f.start) > addDays(now, 365))
      if (past.length) err.dates = `${daysHead(past)}過去の日時には登録できません`
      else if (far.length) err.dates = `${daysHead(far)}1 年以内の日付を選んでください`
    }
    if (!f.place_normal_id) err.placeNormal = '場所を選んでください'
    if (f.place_rain_id && f.place_rain_id === f.place_normal_id)
      err.placeRain = '通常時と違う施設を選んでください'
    if (existing && existing.place_mode === 'RAIN' && !f.place_rain_id) {
      err.placeRain = '雨天時の場所に切り替えています。先に通常時の場所に戻してください'
    }
    if (f.attendance_required && !err.dates && !err.time) {
      const deadline = (d) =>
        new Date(deadlineFor(atTime(d, '00:00'), f.daysBefore, f.deadlineTime))
      const over = f.dates.filter((d) => deadline(d) <= now)
      if (f.dates.some((d) => deadline(d) >= atTime(d, f.start)))
        err.deadline = '回答期限は予定の始まりより前にしてください'
      else if (startChanged && over.length) err.deadline = `${daysHead(over)}回答期限が過ぎています`
    }
    return err
  }
  const hm2 = (iso) => {
    const d = new Date(iso)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }

  function createEvents(f, u) {
    const created = []
    for (const d of [...f.dates].sort()) {
      const ev = {
        id: nextId(db().events),
        department_id: f.department_id,
        title: f.title,
        starts_at: atTime(d, f.start).toISOString(),
        ends_at: atTime(f.multiDay ? f.endDate : d, f.end).toISOString(),
        place_normal_id: f.place_normal_id,
        place_rain_id: f.place_rain_id || null,
        place_mode: 'NORMAL',
        place_switched_at: null,
        attendance_required: f.attendance_required,
        attendance_deadline: f.attendance_required
          ? deadlineFor(atTime(d, '00:00'), f.daysBefore, f.deadlineTime)
          : null,
        created_by: u.id,
        created_at: nowIso(),
        canceled_at: null,
        note: null,
      }
      db().events.push(ev)
      created.push(ev)
    }
    // 登録の通知は必ず送る（1 人 1 通）。連絡は作らない（schedule.md 5.7）
    const first = created[0]
    S.notify({
      type: 'EVENT',
      key: `event-create:${u.id}:${first.created_at}`,
      userIds: recipientIds(f.department_id, u.id),
      title: `新しい予定：${md(first.starts_at)} ${hm(first.starts_at)} ${first.title}${created.length > 1 ? ` ほか ${created.length - 1} 件` : ''}`,
      body: f.department_id == null ? 'クラブ全体の予定' : S.department(f.department_id).name,
      link: `/events/${first.id}`,
    })
    S.save()
    return created
  }

  /** 変えたあとの値で、何が変わるか */
  function diffEvent(ev, f) {
    const startsAt = atTime(f.dates[0], f.start).toISOString()
    const endsAt = atTime(f.multiDay ? f.endDate : f.dates[0], f.end).toISOString()
    const dateChanged =
      dateOnly(startsAt) !== dateOnly(ev.starts_at) || dateOnly(endsAt) !== dateOnly(ev.ends_at)
    const timeChanged = startsAt !== ev.starts_at || endsAt !== ev.ends_at
    const nextPlaceId =
      ev.place_mode === 'RAIN' && f.place_rain_id ? f.place_rain_id : f.place_normal_id
    const placeChanged = nextPlaceId !== S.currentPlace(ev).id
    const answered = db().attendances.filter((a) => a.event_id === ev.id && a.status).length
    return {
      startsAt,
      endsAt,
      dateChanged,
      timeChanged,
      placeChanged,
      titleChanged: f.title !== ev.title,
      anyChanged:
        timeChanged ||
        placeChanged ||
        f.title !== ev.title ||
        f.place_normal_id !== ev.place_normal_id ||
        (f.place_rain_id || null) !== ev.place_rain_id ||
        f.attendance_required !== ev.attendance_required,
      resetCount: dateChanged ? answered : 0,
    }
  }

  function updateEvent(ev, f, u, notify, comment) {
    const d = diffEvent(ev, f)
    const before = { title: ev.title, when: eventWhen(ev), place: S.currentPlace(ev) }
    ev.title = f.title
    ev.starts_at = d.startsAt
    ev.ends_at = d.endsAt
    ev.place_normal_id = f.place_normal_id
    ev.place_rain_id = f.place_rain_id || null
    ev.attendance_required = f.attendance_required
    ev.attendance_deadline = f.attendance_required
      ? deadlineFor(new Date(d.startsAt), f.daysBefore, f.deadlineTime)
      : null
    // 日付が変わったら、回答を未回答に戻す（前の回答は残す。attendance.md 5.4）
    if (d.dateChanged) {
      for (const a of db().attendances.filter((x) => x.event_id === ev.id && x.status)) {
        a.previous_status = a.status
        a.status = null
        a.reset_at = nowIso()
      }
    }
    let ann = null
    if (notify && !ev.canceled_at) {
      const lines = []
      if (before.when !== eventWhen(ev)) lines.push(`日時：${before.when} → ${eventWhen(ev)}`)
      if (d.placeChanged)
        lines.push(`場所：${placeText(before.place)} → ${placeText(S.currentPlace(ev))}`)
      if (before.title !== ev.title) lines.push(`題名：${before.title} → ${ev.title}`)
      if (d.dateChanged && ev.attendance_required)
        lines.push('日付が変わったので、出欠の回答を未回答に戻しました。もう一度答えてください')
      else if (d.timeChanged && ev.attendance_required)
        lines.push('時刻が変わりました。出欠の回答を変える場合は、答え直してください')
      ann = createAnnouncement({
        department_id: ev.department_id,
        sender: u,
        event_id: ev.id,
        event_action: 'UPDATE',
        title: `予定が変わりました：${eventDateLabel(ev)} ${ev.title}`,
        body: withComment(lines.join('\n') || '予定の内容が変わりました', comment),
      })
    }
    S.save()
    return ann
  }

  // ---- 出欠の集計（attendance.md 5.5） ----
  const isLate = (a, ev) =>
    a &&
    a.answered_at &&
    ev.attendance_deadline &&
    new Date(a.answered_at) > new Date(ev.attendance_deadline)
  function attendanceList(ev) {
    const groups = { PRESENT: [], ABSENT: [], NONE: [] }
    const targets = S.attendanceTargets(ev)
    const targetIds = new Set(targets.map((t) => t.id))
    for (const t of targets) {
      const a = S.attendance(ev.id, t.id)
      groups[a && a.status ? a.status : 'NONE'].push({ user: t, a })
    }
    const byKana = (x, y) => x.user.name_kana.localeCompare(y.user.name_kana, 'ja')
    Object.values(groups).forEach((g) => g.sort(byKana))
    const gone = db().attendances.filter(
      (a) => a.event_id === ev.id && a.status && !targetIds.has(a.user_id),
    )
    return { groups, gone }
  }
  function setMemo(ev, personId, memo, u) {
    const a = S.attendance(ev.id, personId)
    if (!a) return
    a.memo = memo || null
    a.answered_by = u.id
    a.answered_at = nowIso()
    S.save()
  }

  // ---- 施設の状況（facility.md 5.4） ----
  const dayStr = (d) => dateOnly(d)
  /** 状況の期間と、日の範囲 [from, to]（YYYY-MM-DD）が 1 日でも重なるか */
  const overlaps = (st, from, to) =>
    (!st.starts_on || st.starts_on <= to) && (!st.ends_on || st.ends_on >= from)
  const openStatuses = (placeId) =>
    db().place_statuses.filter((s) => s.place_id === placeId && !s.resolved_at)
  /** 予定の日（始まりの日〜終わりの日）に重なる、解決していない状況 */
  function statusesForEvent(placeId, startsAt, endsAt) {
    const from = dayStr(startsAt)
    const to = dayStr(endsAt)
    return openStatuses(placeId).filter((s) => overlaps(s, from, to))
  }
  /** 施設の今の状況：今・予定あり・期間が過ぎた に分ける */
  function placeState(placeId, now) {
    const today = dayStr(now || new Date())
    const open = openStatuses(placeId).sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at),
    )
    const current = open.filter((s) => overlaps(s, today, today))
    const upcoming = open.filter((s) => s.starts_on && s.starts_on > today)
    const expired = open.filter((s) => s.ends_on && s.ends_on < today)
    const unavailable = current.filter((s) => s.stage === 'UNAVAILABLE')
    const stage = unavailable.length ? 'UNAVAILABLE' : current.length ? 'CAUTION' : null
    const top = unavailable[0] || current[0] || null
    return { stage, current, upcoming, expired, top }
  }
  const statusLabel = (stage) => (stage === 'UNAVAILABLE' ? '使えない' : '一部使えない')

  function logStatus(st, action, u) {
    db().place_status_logs.push({
      id: nextId(db().place_status_logs),
      status_id: st.id,
      action,
      stage: st.stage,
      body: st.body,
      starts_on: st.starts_on,
      ends_on: st.ends_on,
      actor_id: u.id,
      created_at: nowIso(),
    })
  }
  /** 状況を入れた・直したとき、新しく対象になる予定（これからの、場所がこの施設の予定） */
  function affectedEvents(st, beforeIds) {
    const now = new Date()
    return db()
      .events.filter((e) => !e.canceled_at && new Date(e.ends_at) > now)
      .filter((e) => e.place_normal_id === st.place_id || e.place_rain_id === st.place_id)
      .filter((e) => overlaps(st, dayStr(e.starts_at), dayStr(e.ends_at)))
      .filter((e) => !(beforeIds || []).includes(e.id))
  }
  /** 通知を作って、送る先の説明を返す（facility.md 5.6）。「使えない」のときだけ送る。入れた本人には送らない */
  function facilityNoticeText(st, events, u) {
    if (st.stage !== 'UNAVAILABLE' || !events.length) return ''
    S.notify({
      type: 'FACILITY',
      key: `place-status:${st.id}:${st.updated_at}`,
      userIds: S.facilityTargets(events).filter((id) => id !== u.id),
      title: S.facilityTitle(st),
      body: `${st.body}（対象の予定 ${events.length} 件）`,
      link: `/places/${st.place_id}`,
    })
    const depts = [...new Set(events.map((e) => e.department_id))]
    const names = depts.filter((d) => d != null).map((d) => `${S.department(d).short}部門の指導者`)
    return `${[...names, '事務局'].join('と')}に知らせました（対象の予定 ${events.length} 件）`
  }
  function saveStatus(placeId, f, u, existing) {
    if (existing) {
      const before =
        existing.stage === 'UNAVAILABLE' ? affectedEvents(existing).map((e) => e.id) : []
      Object.assign(existing, f, { updated_at: nowIso() })
      logStatus(existing, 'UPDATE', u)
      S.save()
      return facilityNoticeText(existing, affectedEvents(existing, before), u)
    }
    const st = {
      id: nextId(db().place_statuses),
      place_id: placeId,
      ...f,
      created_by: u.id,
      created_at: nowIso(),
      updated_at: nowIso(),
      resolved_at: null,
      resolved_by: null,
    }
    db().place_statuses.push(st)
    logStatus(st, 'CREATE', u)
    S.save()
    return facilityNoticeText(st, affectedEvents(st), u)
  }
  function resolveStatus(st, u) {
    st.resolved_at = nowIso()
    st.resolved_by = u.id
    logStatus(st, 'RESOLVE', u)
    S.save()
  }
  function reopenStatus(st, u) {
    st.resolved_at = null
    st.resolved_by = null
    logStatus(st, 'REOPEN', u)
    st.updated_at = nowIso()
    S.save()
    return facilityNoticeText(st, affectedEvents(st), u)
  }

  // ---- 書き込み（facility.md 5.8） ----
  function addNote(placeId, body, u) {
    db().place_notes.push({
      id: nextId(db().place_notes),
      place_id: placeId,
      created_by: u.id,
      body,
      created_at: nowIso(),
      edited_at: null,
      deleted_at: null,
      deleted_by: null,
    })
    S.save()
  }

  // ---- 施設の登録・変更（facility.md 5.1〜5.3・5.7） ----
  const norm = (s) =>
    String(s || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/\s+/g, '')
  /** 似た名前：どちらかがもう一方を含む（使用停止も含める） */
  function similarPlaces(name, excludeId) {
    const n = norm(name)
    if (!n) return []
    return db()
      .places.filter((p) => p.id !== excludeId)
      .filter((p) =>
        [p.name, p.alias].some((x) => {
          const m = norm(x)
          return m && (m.includes(n) || n.includes(m))
        }),
      )
  }
  const futureEventsUsing = (placeId) =>
    db()
      .events.filter((e) => new Date(e.ends_at) > new Date() && !e.canceled_at)
      .filter((e) => e.place_normal_id === placeId || e.place_rain_id === placeId)
      .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))
  const anyEventsUsing = (placeId) =>
    db().events.some((e) => e.place_normal_id === placeId || e.place_rain_id === placeId)

  function savePlace(f, u, existing, notice) {
    if (existing) {
      const before = { name: existing.name, address: existing.address }
      Object.assign(existing, f)
      if (notice) {
        const events = futureEventsUsing(existing.id)
        const changes = []
        if (before.name !== existing.name)
          changes.push(`正式名称：${before.name} → ${existing.name}`)
        if (before.address !== existing.address)
          changes.push(`住所：${before.address} → ${existing.address}`)
        const key = `place-update:${existing.id}:${nowIso()}` // 2 つの部門にいる人にも 1 通
        const make = (deptId, list) =>
          createAnnouncement({
            department_id: deptId,
            sender: u,
            notifyKey: key,
            title: notice.title,
            body: `${notice.body}\n\n${changes.join('\n')}\n\n対象の予定：\n${list.map((e) => `・${eventWhen(e)} ${e.title}`).join('\n')}`,
          })
        // 全体の予定が 1 つでもあれば全体連絡を 1 つ、なければ部門ごとに 1 つ（facility.md 5.7）
        if (events.some((e) => e.department_id == null)) make(null, events)
        else
          for (const d of [...new Set(events.map((e) => e.department_id))])
            make(
              d,
              events.filter((e) => e.department_id === d),
            )
      }
      S.save()
      return existing
    }
    const p = { id: nextId(db().places), ...f, retired_at: null }
    db().places.push(p)
    S.save()
    return p
  }
  function deletePlace(p) {
    const d = db()
    const statusIds = d.place_statuses.filter((s) => s.place_id === p.id).map((s) => s.id)
    d.places = d.places.filter((x) => x.id !== p.id)
    d.place_images = d.place_images.filter((x) => x.place_id !== p.id)
    d.place_notes = d.place_notes.filter((x) => x.place_id !== p.id)
    d.place_statuses = d.place_statuses.filter((x) => x.place_id !== p.id)
    d.place_status_logs = d.place_status_logs.filter((x) => !statusIds.includes(x.status_id))
    S.save()
  }

  // ---- 連絡先（calendar-contacts.md 5.9） ----
  const byKana = (a, b) => a.name_kana.localeCompare(b.name_kana, 'ja')
  function officeContacts() {
    return db()
      .users.filter((u) => !u.deleted_at && S.isOffice(u) && u.phone && u.phone_public)
      .sort(byKana)
  }
  function deptPeople(deptId, role) {
    return [
      ...new Set(
        db()
          .memberships.filter((m) => m.department_id === deptId && m.role === role)
          .map((m) => m.user_id),
      ),
    ]
      .map((id) => S.user(id))
      .filter((u) => u && !u.deleted_at)
      .sort(byKana)
  }
  /**
   * 表示用にハイフンを入れる（保存はハイフンなしの決まり）
   * - 11 桁（携帯・050 など）：090-1234-5678
   * - 0120・0570（フリーダイヤルなど）：0120-000-111。0800 は 11 桁で 0800-123-4567
   * - 03・06（東京・大阪）：03-1234-5678
   * - そのほかの 10 桁の固定電話：045-123-4567（市外局番 3 桁の形。4〜5 桁の局番の地域も、この形で出す）
   */
  function formatPhone(p) {
    const n = String(p || '').replace(/\D/g, '')
    const cut = (...sizes) => {
      const parts = []
      let i = 0
      for (const size of sizes) {
        parts.push(n.slice(i, i + size))
        i += size
      }
      return parts.join('-')
    }
    if (n.length === 11) return /^0800/.test(n) ? cut(4, 3, 4) : cut(3, 4, 4)
    if (n.length !== 10) return n
    if (/^0(120|570)/.test(n)) return cut(4, 3, 3)
    if (/^0[36]/.test(n)) return cut(2, 4, 4)
    return cut(3, 3, 4)
  }
  const telHref = (p) => `tel:${String(p || '').replace(/\D/g, '')}`

  Object.assign(S, {
    ended,
    canManageEvent,
    canEditEvent,
    creatableScopes,
    recipientIds,
    audienceLabel,
    createAnnouncement,
    eventWhen,
    switchPlace,
    cancelEvent,
    uncancelEvent,
    validateEvent,
    createEvents,
    diffEvent,
    updateEvent,
    hm2,
    isLate,
    attendanceList,
    setMemo,
    statusesForEvent,
    placeState,
    statusLabel,
    saveStatus,
    resolveStatus,
    reopenStatus,
    affectedEvents,
    addNote,
    similarPlaces,
    futureEventsUsing,
    anyEventsUsing,
    savePlace,
    deletePlace,
    officeContacts,
    deptPeople,
    formatPhone,
    telHref,
  })
})(window)
