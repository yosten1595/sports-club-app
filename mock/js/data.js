/*
 * ダミーデータ（DB の代わり）
 * テーブルの形は docs/04_er_diagram.md に合わせている（列は、画面に要るものだけ）。
 *   club_settings / departments / users / memberships / guardian_students
 *   places / place_images / place_statuses / place_status_logs / place_notes / events / attendances
 *   announcements / announcement_recipients / announcement_images
 *   questions / question_posts / question_post_mentions / question_images / faqs
 * 日時は「作った日」からの相対で作る。日がたったら store.js が日付をずらす。
 * 乱数は決まった種から作るので、何度作っても同じデータになる。
 */
;(function (root) {
  'use strict'

  const { addDays, at, startOfDay, seededRandom, MIN, HOUR, DAY } = root.U

  const PASSWORD = 'password123'

  // [姓, せい]
  const FAMILY = [
    ['鈴木', 'すずき'],
    ['田中', 'たなか'],
    ['伊藤', 'いとう'],
    ['渡辺', 'わたなべ'],
    ['山本', 'やまもと'],
    ['小林', 'こばやし'],
    ['加藤', 'かとう'],
    ['吉田', 'よしだ'],
    ['佐々木', 'ささき'],
    ['山口', 'やまぐち'],
    ['松本', 'まつもと'],
    ['井上', 'いのうえ'],
    ['木村', 'きむら'],
    ['林', 'はやし'],
    ['清水', 'しみず'],
    ['山崎', 'やまざき'],
    ['森', 'もり'],
    ['池田', 'いけだ'],
    ['橋本', 'はしもと'],
    ['阿部', 'あべ'],
    ['石川', 'いしかわ'],
    ['前田', 'まえだ'],
    ['藤田', 'ふじた'],
    ['小川', 'おがわ'],
    ['岡田', 'おかだ'],
    ['後藤', 'ごとう'],
    ['長谷川', 'はせがわ'],
    ['村上', 'むらかみ'],
    ['近藤', 'こんどう'],
    ['坂本', 'さかもと'],
    ['遠藤', 'えんどう'],
    ['青木', 'あおき'],
    ['西村', 'にしむら'],
    ['福田', 'ふくだ'],
    ['太田', 'おおた'],
    ['三浦', 'みうら'],
    ['藤井', 'ふじい'],
    ['岡本', 'おかもと'],
    ['松田', 'まつだ'],
    ['中川', 'なかがわ'],
    ['原田', 'はらだ'],
    ['小野', 'おの'],
    ['竹内', 'たけうち'],
    ['金子', 'かねこ'],
    ['石井', 'いしい'],
    ['上田', 'うえだ'],
    ['森田', 'もりた'],
    ['柴田', 'しばた'],
  ]
  const ADULT_GIVEN = [
    ['直樹', 'なおき'],
    ['智子', 'ともこ'],
    ['浩二', 'こうじ'],
    ['裕子', 'ゆうこ'],
    ['大輔', 'だいすけ'],
    ['真由美', 'まゆみ'],
    ['拓也', 'たくや'],
    ['香織', 'かおり'],
    ['明美', 'あけみ'],
    ['剛', 'つよし'],
    ['綾', 'あや'],
    ['修', 'おさむ'],
    ['陽子', 'ようこ'],
    ['達也', 'たつや'],
    ['美咲', 'みさき'],
    ['和也', 'かずや'],
    ['千尋', 'ちひろ'],
    ['亮', 'りょう'],
    ['麻衣', 'まい'],
    ['正人', 'まさと'],
  ]
  const CHILD_GIVEN = [
    ['陽菜', 'ひな'],
    ['蓮', 'れん'],
    ['結衣', 'ゆい'],
    ['悠真', 'ゆうま'],
    ['葵', 'あおい'],
    ['湊', 'みなと'],
    ['颯太', 'そうた'],
    ['芽依', 'めい'],
    ['陽翔', 'はると'],
    ['美桜', 'みお'],
    ['樹', 'いつき'],
    ['心春', 'こはる'],
    ['大翔', 'ひろと'],
    ['莉子', 'りこ'],
    ['結菜', 'ゆいな'],
    ['律', 'りつ'],
    ['杏', 'あん'],
    ['奏太', 'かなた'],
    ['紬', 'つむぎ'],
    ['健太', 'けんた'],
    ['楓', 'かえで'],
    ['陸', 'りく'],
    ['花', 'はな'],
    ['海斗', 'かいと'],
    ['七海', 'ななみ'],
  ]

  function build(now) {
    const rand = seededRandom(20261227)
    const pick = (list) => list[Math.floor(rand() * list.length)]
    const today = startOfDay(now)
    const ago = (ms) => new Date(now.getTime() - ms).toISOString()

    const db = {
      club_settings: {
        id: 1,
        name: 'みどり台スポーツクラブ',
        representative_phone: '0120-000-111',
      },
      departments: [
        {
          id: 1,
          name: 'サッカー部門',
          short: 'サッカー',
          representative_phone: '090-1000-0001',
          sort_order: 1,
          closed_at: null,
        },
        {
          id: 2,
          name: 'バスケットボール部門',
          short: 'バスケ',
          representative_phone: null,
          sort_order: 2,
          closed_at: null,
        },
        {
          id: 3,
          name: '陸上部門',
          short: '陸上',
          representative_phone: '090-1000-0003',
          sort_order: 3,
          closed_at: null,
        },
      ],
      users: [],
      memberships: [],
      guardian_students: [],
      places: [],
      place_images: [],
      place_statuses: [],
      place_status_logs: [],
      place_notes: [],
      events: [],
      attendances: [],
      announcements: [],
      announcement_recipients: [],
      announcement_images: [],
      questions: [],
      question_posts: [],
      question_post_mentions: [],
      question_images: [],
      faqs: [],
    }

    // ---- ユーザー・所属 ----
    let membershipId = 1
    function addUser(o) {
      const id = db.users.length + 1
      const u = {
        id,
        email: o.email || null,
        login_id: o.login_id || null,
        family_name: o.family[0],
        given_name: o.given[0],
        family_name_kana: o.family[1],
        given_name_kana: o.given[1],
        name: `${o.family[0]} ${o.given[0]}`,
        name_kana: `${o.family[1]} ${o.given[1]}`,
        phone: o.phone || null,
        phone_public: !!o.phone_public,
        password: PASSWORD, // モックなので平文（本番はハッシュ）
        created_at: ago((200 + id) * DAY),
        deleted_at: null,
      }
      if (!u.email && !u.login_id) u.email = `user${String(id).padStart(3, '0')}@example.com`
      db.users.push(u)
      // 利用者は全員クラブ会員の行を持つ（ER 図 2.1）
      addRole(u.id, null, 'CLUB_MEMBER')
      return u
    }
    function addRole(userId, departmentId, role) {
      const dup = db.memberships.some(
        (m) => m.user_id === userId && m.department_id === departmentId && m.role === role,
      )
      if (dup) return
      db.memberships.push({
        id: membershipId++,
        user_id: userId,
        department_id: departmentId,
        role,
        created_at: ago(180 * DAY),
      })
    }
    function linkChild(guardian, child, departmentId) {
      db.guardian_students.push({ guardian_id: guardian.id, student_id: child.id })
      if (departmentId) addRole(guardian.id, departmentId, 'GUARDIAN')
    }

    // 事務局
    const office1 = addUser({
      family: ['中村', 'なかむら'],
      given: ['恵子', 'けいこ'],
      email: 'jimu@example.com',
      phone: '090-1111-0001',
      phone_public: true,
    })
    addRole(office1.id, null, 'OFFICE')
    const office2 = addUser({
      family: ['小島', 'こじま'],
      given: ['隆', 'たかし'],
      email: 'office2@example.com',
    })
    addRole(office2.id, null, 'OFFICE')

    // 指導者（デモ用の coach@ はサッカーの指導者で、陸上の保護者でもある）
    const coach = addUser({
      family: ['山田', 'やまだ'],
      given: ['健一', 'けんいち'],
      email: 'coach@example.com',
      phone: '090-2222-0001',
      phone_public: true,
    })
    addRole(coach.id, 1, 'COACH')
    const coaches = { 1: [coach], 2: [], 3: [] }
    const coachPlan = { 1: 3, 2: 3, 3: 3 }
    let familyIndex = 0
    const nextFamily = () => FAMILY[familyIndex++ % FAMILY.length]
    for (const deptId of [1, 2, 3]) {
      for (let i = 0; i < coachPlan[deptId]; i++) {
        const c = addUser({
          family: nextFamily(),
          given: pick(ADULT_GIVEN),
          phone: `090-2222-${String(deptId * 10 + i + 1).padStart(4, '0')}`,
          phone_public: rand() < 0.6,
        })
        addRole(c.id, deptId, 'COACH')
        coaches[deptId].push(c)
      }
    }

    // デモ用の保護者（子が 2 人：サッカーとバスケ）
    const parent = addUser({
      family: ['佐藤', 'さとう'],
      given: ['美穂', 'みほ'],
      email: 'parent@example.com',
    })
    const sakura = addUser({
      family: ['佐藤', 'さとう'],
      given: ['さくら', 'さくら'],
      login_id: 'sakura01',
    })
    addRole(sakura.id, 1, 'STUDENT')
    linkChild(parent, sakura, 1)
    const yamato = addUser({
      family: ['佐藤', 'さとう'],
      given: ['大和', 'やまと'],
      login_id: 'yamato01',
    })
    addRole(yamato.id, 2, 'STUDENT')
    linkChild(parent, yamato, 2)

    // 指導者の子（陸上）
    const shota = addUser({
      family: ['山田', 'やまだ'],
      given: ['翔太', 'しょうた'],
      login_id: 'shota01',
    })
    addRole(shota.id, 3, 'STUDENT')
    linkChild(coach, shota, 3)

    // 部門のほかの生徒と保護者
    const studentPlan = { 1: 15, 2: 13, 3: 12 }
    const singleChildGuardians = []
    let kidNo = 1
    for (const deptId of [1, 2, 3]) {
      for (let i = 0; i < studentPlan[deptId]; i++) {
        // 4 人に 1 人くらいは、ほかの部門にいるきょうだいと同じ保護者
        let guardian = null
        if (singleChildGuardians.length && rand() < 0.25) {
          guardian = singleChildGuardians.splice(
            Math.floor(rand() * singleChildGuardians.length),
            1,
          )[0]
        }
        const family = guardian ? [guardian.family_name, guardian.family_name_kana] : nextFamily()
        const older = rand() < 0.2 // 中学生くらいの子はメールアドレスを持つ
        // きょうだいで同じ名前にならないように選び直す
        const taken = guardian
          ? db.guardian_students
              .filter((g) => g.guardian_id === guardian.id)
              .map((g) => db.users[g.student_id - 1].given_name)
          : []
        let given = pick(CHILD_GIVEN)
        while (taken.includes(given[0])) given = pick(CHILD_GIVEN)
        const child = addUser({
          family,
          given,
          login_id: older ? null : `kid${String(kidNo).padStart(3, '0')}`,
        })
        kidNo++
        addRole(child.id, deptId, 'STUDENT')
        if (!guardian) {
          guardian = addUser({ family, given: pick(ADULT_GIVEN) })
          singleChildGuardians.push(guardian)
        }
        linkChild(guardian, child, deptId)
      }
    }

    // 部門なしのクラブ会員（デモ用の member@ と、その子）
    const member = addUser({
      family: ['高橋', 'たかはし'],
      given: ['由美', 'ゆみ'],
      email: 'member@example.com',
    })
    const rin = addUser({ family: ['高橋', 'たかはし'], given: ['凛', 'りん'], login_id: 'rin01' })
    linkChild(member, rin, null)
    for (let i = 0; i < 9; i++) {
      const adult = addUser({ family: nextFamily(), given: pick(ADULT_GIVEN) })
      if (i < 2) {
        const kid = addUser({
          family: [adult.family_name, adult.family_name_kana],
          given: pick(CHILD_GIVEN),
          login_id: `kid${String(kidNo++).padStart(3, '0')}`,
        })
        linkChild(adult, kid, null)
      }
    }

    // ---- 施設 ----
    const places = [
      ['みどり小学校 グラウンド', '小学校G', '市内みどり台 1-2-3'],
      ['中央市民体育館', '市民体', '市内中央 4-5-6'],
      ['さくら台陸上競技場', '競技場', '市内さくら台 7-8'],
      ['ひがし公園 多目的広場', 'ひがし公園', '市内東町 2-10'],
      ['第二体育館', '二体', '市内みどり台 3-1'],
      ['クラブハウス 会議室', 'クラブハウス', '市内みどり台 1-1-1'],
    ]
    places.forEach(([name, alias, address], i) =>
      db.places.push({ id: i + 1, name, alias, address, note: null, retired_at: null }),
    )
    db.places[0].note = '正門は 17 時に閉まるので、西門から入ってください。駐車場はありません'
    db.places[1].note = '入口は北側。駐車場は 30 台（土日は混みます）'
    db.places[2].note = 'スパイクは 9mm まで'
    // 施設の写真（プロトタイプでは見本の画像を出す）
    let placeImageId = 1
    for (const [placeId, count] of [
      [1, 2],
      [2, 3],
      [3, 1],
      [5, 1],
    ]) {
      for (let i = 0; i < count; i++) {
        db.place_images.push({
          id: placeImageId++,
          place_id: placeId,
          sort_order: i,
          label: ['入口', '駐車場', '外観'][i],
        })
      }
    }
    // 施設の状況：[施設, 段階, 内容, いつから(日), いつまで(日), 入れた人, 何日前, 解決した?]
    const statusPlan = [
      [5, 'UNAVAILABLE', '照明の故障で、夜は使えません', -2, 10, coaches[2][0], 2, false],
      [1, 'CAUTION', '南側のゴールのネットが破れている', -5, null, coach, 5, false],
      [2, 'UNAVAILABLE', '改修工事のため使えません', 10, 40, office1, 7, false],
      [4, 'CAUTION', '雨の後は南側が水たまりになる', -20, -1, coaches[1][1], 20, false],
      [3, 'UNAVAILABLE', 'トラックの補修工事', -30, -15, coaches[3][0], 31, true],
    ]
    statusPlan.forEach(([placeId, stage, body, from, to, by, daysAgo, resolved], i) => {
      const st = {
        id: i + 1,
        place_id: placeId,
        stage,
        body,
        starts_on: from == null ? null : dateOnly(addDays(today, from)),
        ends_on: to == null ? null : dateOnly(addDays(today, to)),
        created_by: by.id,
        created_at: ago(daysAgo * DAY),
        updated_at: ago(daysAgo * DAY),
        resolved_at: resolved ? ago((daysAgo - 16) * DAY) : null,
        resolved_by: resolved ? by.id : null,
      }
      db.place_statuses.push(st)
      db.place_status_logs.push({
        id: db.place_status_logs.length + 1,
        status_id: st.id,
        action: 'CREATE',
        stage,
        body,
        starts_on: st.starts_on,
        ends_on: st.ends_on,
        actor_id: by.id,
        created_at: st.created_at,
      })
      if (resolved) {
        db.place_status_logs.push({
          id: db.place_status_logs.length + 1,
          status_id: st.id,
          action: 'RESOLVE',
          stage,
          body,
          starts_on: st.starts_on,
          ends_on: st.ends_on,
          actor_id: by.id,
          created_at: st.resolved_at,
        })
      }
    })
    // 情報共有の書き込み
    const notes = [
      [1, coaches[1][1], '雨の次の日は、グラウンドの西側がぬかるみます', 3],
      [1, coach, 'ボールの倉庫の鍵は、事務室で借ります', 9],
      [2, office2, '駐車場は 8 時半まで開きません', 12],
      [3, coaches[3][0], '更衣室は 2 階です。貴重品はロッカーへ', 6],
    ]
    notes.forEach(([placeId, by, body, daysAgo], i) =>
      db.place_notes.push({
        id: i + 1,
        place_id: placeId,
        created_by: by.id,
        body,
        created_at: ago(daysAgo * DAY),
        edited_at: null,
        deleted_at: null,
        deleted_by: null,
      }),
    )

    // ---- 予定 ----
    // [部門, 曜日(0=日), 開始時, 開始分, 終了時, 終了分, 題名, 通常の場所, 雨天の場所]
    const patterns = [
      [1, 2, 17, 0, 18, 30, '練習', 1, 2],
      [1, 4, 17, 0, 18, 30, '練習', 1, 2],
      [1, 6, 9, 0, 12, 0, '練習', 4, 2],
      [2, 1, 18, 0, 20, 0, '練習', 2, null],
      [2, 3, 18, 0, 20, 0, '練習', 5, null],
      [2, 5, 18, 0, 20, 0, '練習', 2, null],
      [3, 2, 16, 30, 18, 0, '練習', 3, 5],
      [3, 6, 9, 0, 11, 0, '練習', 3, 5],
    ]
    let eventId = 1
    function addEvent(o) {
      const ev = {
        id: eventId++,
        department_id: o.department_id,
        title: o.title,
        starts_at: o.starts_at,
        ends_at: o.ends_at,
        place_normal_id: o.place_normal_id,
        place_rain_id: o.place_rain_id || null,
        place_mode: o.place_mode || 'NORMAL',
        place_switched_at: o.place_switched_at || null,
        attendance_required: o.attendance_required !== false,
        attendance_deadline: o.attendance_deadline || null,
        created_by: o.created_by,
        created_at: ago(20 * DAY),
        canceled_at: o.canceled_at || null,
        note: o.note || null,
      }
      db.events.push(ev)
      return ev
    }
    const firstCoach = (deptId) => (deptId ? coaches[deptId][0].id : office1.id)

    // 今日の特別な予定（サッカーは雨天時の場所に切り替え、バスケは中止）
    const todaySoccer = addEvent({
      department_id: 1,
      title: '練習',
      starts_at: at(today, 17, 0),
      ends_at: at(today, 18, 30),
      place_normal_id: 1,
      place_rain_id: 2,
      place_mode: 'RAIN',
      place_switched_at: ago(2 * HOUR),
      attendance_deadline: at(addDays(today, -1), 20, 0),
      created_by: coach.id,
    })
    const todayBasket = addEvent({
      department_id: 2,
      title: '練習',
      starts_at: at(today, 18, 0),
      ends_at: at(today, 20, 0),
      place_normal_id: 2,
      canceled_at: ago(3 * HOUR),
      attendance_deadline: at(addDays(today, -1), 20, 0),
      created_by: coaches[2][0].id,
    })

    for (let offset = -21; offset <= 35; offset++) {
      const day = addDays(today, offset)
      for (const [deptId, wd, sh, sm, eh, em, title, normal, rain] of patterns) {
        if (day.getDay() !== wd) continue
        if (offset === 0 && (deptId === 1 || deptId === 2)) continue // 上で作った
        addEvent({
          department_id: deptId,
          title,
          starts_at: at(day, sh, sm),
          ends_at: at(day, eh, em),
          place_normal_id: normal,
          place_rain_id: rain,
          attendance_deadline: at(addDays(day, -1), 20, 0),
          created_by: firstCoach(deptId),
        })
      }
    }
    // 夜に開いてもホームで確かめられるように、明日からの予定にも雨天の切り替えと中止を 1 つずつ置く
    const upcoming = (deptId) =>
      db.events
        .filter((e) => e.department_id === deptId && new Date(e.starts_at) >= addDays(today, 1))
        .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))[0]
    const nextSoccer = upcoming(1)
    nextSoccer.place_mode = 'RAIN'
    nextSoccer.place_switched_at = ago(1 * HOUR)
    const nextTrack = upcoming(3)
    nextTrack.canceled_at = ago(5 * HOUR)

    // 陸上の合宿（日をまたぐ予定）
    addEvent({
      department_id: 3,
      title: '冬合宿',
      starts_at: at(addDays(today, 8), 9, 0),
      ends_at: at(addDays(today, 10), 15, 0),
      place_normal_id: 3,
      attendance_deadline: at(addDays(today, 4), 20, 0),
      created_by: coaches[3][0].id,
      note: '持ち物：着替え 3 日分・水筒・保険証のコピー',
    })
    // クラブ全体の予定
    addEvent({
      department_id: null,
      title: 'クラブ交流会',
      starts_at: at(addDays(today, 3), 10, 0),
      ends_at: at(addDays(today, 3), 12, 0),
      place_normal_id: 4,
      place_rain_id: 2,
      attendance_deadline: at(addDays(today, 1), 20, 0),
      created_by: office1.id,
    })
    addEvent({
      department_id: null,
      title: 'クラブ総会',
      starts_at: at(addDays(today, 12), 19, 0),
      ends_at: at(addDays(today, 12), 20, 30),
      place_normal_id: 6,
      attendance_deadline: at(addDays(today, 9), 20, 0),
      created_by: office1.id,
    })
    addEvent({
      department_id: null,
      title: '公園の清掃活動',
      starts_at: at(addDays(today, -5), 9, 0),
      ends_at: at(addDays(today, -5), 10, 30),
      place_normal_id: 4,
      attendance_required: false,
      created_by: office1.id,
    })

    // ---- 出欠 ----
    // デモ用の人の、これからの予定は答えずに残す（自分で押して確かめられるように）
    const demoIds = new Set([
      parent.id,
      sakura.id,
      yamato.id,
      shota.id,
      coach.id,
      member.id,
      rin.id,
      office1.id,
    ])
    const studentsOf = (deptId) =>
      db.memberships
        .filter((m) => m.department_id === deptId && m.role === 'STUDENT')
        .map((m) => m.user_id)
    const guardiansOf = (childId) =>
      db.guardian_students.filter((g) => g.student_id === childId).map((g) => g.guardian_id)
    let attendanceId = 1
    for (const ev of db.events) {
      if (!ev.attendance_required) continue
      const start = new Date(ev.starts_at)
      const daysAhead = (start - today) / DAY
      if (daysAhead > 14) continue
      const future = start > now
      const p = future ? Math.max(0.25, 0.7 - daysAhead * 0.05) : 0.95
      const targets = ev.department_id ? studentsOf(ev.department_id) : db.users.map((u) => u.id)
      for (const userId of targets) {
        if (future && demoIds.has(userId)) continue
        if (rand() > p) continue
        const by = guardiansOf(userId)
        const answeredBy = by.length && rand() < 0.7 ? by[0] : userId
        const answeredAt = new Date(
          Math.min(start.getTime() - HOUR, now.getTime() - rand() * 3 * DAY),
        )
        db.attendances.push({
          id: attendanceId++,
          event_id: ev.id,
          user_id: userId,
          status: rand() < 0.8 ? 'PRESENT' : 'ABSENT',
          memo: null,
          answered_by: answeredBy,
          answered_at: answeredAt.toISOString(),
        })
      }
    }

    // ---- 連絡 ----
    function recipientsFor(departmentId, senderId) {
      const ids = departmentId
        ? [
            ...new Set(
              db.memberships.filter((m) => m.department_id === departmentId).map((m) => m.user_id),
            ),
          ]
        : db.users.map((u) => u.id)
      return ids.filter((id) => id !== senderId)
    }
    let announcementId = 1
    // demoRead: デモ用の人が読んだか（書いていなければ読んだことにする）
    function addAnnouncement(o) {
      const a = {
        id: announcementId++,
        department_id: o.department_id,
        sender_id: o.sender_id,
        event_id: o.event_id || null,
        event_action: o.event_action || null,
        title: o.title,
        body: o.body,
        is_urgent: !!o.is_urgent,
        created_at: ago(o.ago),
        edited_at: o.edited ? ago(o.edited) : null,
        renotify_count: o.renotified ? o.renotified.length : 0,
        last_renotified_at: o.renotified ? ago(Math.min(...o.renotified)) : null,
      }
      db.announcements.push(a)
      ;(o.photos || []).forEach((label, i) =>
        db.announcement_images.push({
          id: db.announcement_images.length + 1,
          announcement_id: a.id,
          label,
          sort_order: i,
          deleted_at: null,
          deleted_by: null,
        }),
      )
      for (const userId of o.recipients || recipientsFor(a.department_id, a.sender_id)) {
        let read
        if (demoIds.has(userId)) read = !(o.unreadFor || []).includes(userId)
        else read = rand() < o.readRate
        const readAt = read ? new Date(now.getTime() - rand() * o.ago).toISOString() : null
        db.announcement_recipients.push({ announcement_id: a.id, user_id: userId, read_at: readAt })
      }
      return a
    }
    addAnnouncement({
      department_id: null,
      sender_id: office1.id,
      title: '不審者情報について',
      body: '本日、みどり台 2 丁目付近で不審者の情報がありました。\n練習の行き帰りは、できるだけ複数で行動してください。お迎えの方は、グラウンドの入口までお願いします。',
      is_urgent: true,
      ago: 100 * MIN,
      readRate: 0.35,
      unreadFor: [parent.id, sakura.id, yamato.id, shota.id, coach.id, member.id, rin.id],
    })
    addAnnouncement({
      department_id: 1,
      sender_id: coach.id,
      event_id: todaySoccer.id,
      event_action: 'RAIN',
      title: '【雨天】今日の練習は中央市民体育館で行います',
      body: 'グラウンドが使えないため、今日の練習は雨天時の場所（中央市民体育館）で行います。室内シューズを持ってきてください。',
      ago: 2 * HOUR,
      readRate: 0.5,
      unreadFor: [parent.id, sakura.id],
    })
    addAnnouncement({
      department_id: 2,
      sender_id: coaches[2][0].id,
      event_id: todayBasket.id,
      event_action: 'CANCEL',
      title: '【中止】今日の練習は中止します',
      body: '指導者の都合により、今日の練習は中止します。次回は通常どおりです。',
      ago: 3 * HOUR,
      readRate: 0.6,
    })
    addAnnouncement({
      department_id: 1,
      sender_id: coach.id,
      event_id: nextSoccer.id,
      event_action: 'RAIN',
      title: `【雨天】${root.U.md(nextSoccer.starts_at)}の練習は中央市民体育館で行います`,
      body: '雨の予報のため、雨天時の場所に切り替えます。室内シューズを持ってきてください。',
      ago: 1 * HOUR,
      readRate: 0.3,
      unreadFor: [parent.id, sakura.id],
    })
    addAnnouncement({
      department_id: 3,
      sender_id: coaches[3][0].id,
      event_id: nextTrack.id,
      event_action: 'CANCEL',
      title: `【中止】${root.U.md(nextTrack.starts_at)}の練習は中止します`,
      body: '競技場の整備のため、この日の練習は中止します。',
      ago: 5 * HOUR,
      readRate: 0.7,
      unreadFor: [coach.id, shota.id],
    })
    addAnnouncement({
      department_id: 1,
      sender_id: coach.id,
      title: '年末の練習日程について',
      body: '年末は 12/28 まで練習します。年始は 1/6 からです。都合の悪い日は出欠で「欠席」にしてください。',
      ago: 2 * DAY,
      edited: 2 * DAY - 40 * MIN,
      renotified: [DAY],
      readRate: 0.48,
      unreadFor: [parent.id],
    })
    addAnnouncement({
      department_id: 1,
      sender_id: coaches[1][1].id,
      title: '忘れ物があります',
      body: '昨日の練習のあと、グラウンドに水筒とタオルの忘れ物がありました。\n写真を見て、心当たりのある方は次の練習のときに声をかけてください。',
      ago: 26 * HOUR,
      readRate: 0.4,
      photos: ['水筒', 'タオル'],
      unreadFor: [parent.id, sakura.id],
    })
    addAnnouncement({
      department_id: 3,
      sender_id: coaches[3][1].id,
      title: '競技場の倒木について',
      body: '競技場の入口の近くで木が倒れています。片付くまで、北側の入口を使ってください。',
      ago: 30 * HOUR,
      readRate: 0.6,
      photos: ['倒木', '北側の入口', '案内の地図'],
      unreadFor: [coach.id],
    })
    addAnnouncement({
      department_id: null,
      sender_id: office1.id,
      title: 'クラブ交流会のお知らせ',
      body: '部門をこえて交流する会を開きます。ご家族での参加も歓迎です。出欠は予定の画面から答えてください。',
      ago: 3 * DAY,
      readRate: 0.8,
    })
    addAnnouncement({
      department_id: 3,
      sender_id: coaches[3][0].id,
      title: '冬合宿のしおり',
      body: '冬合宿のしおりです。持ち物と集合の時刻を確かめておいてください。',
      ago: 4 * DAY,
      readRate: 0.55,
      unreadFor: [coach.id, shota.id],
    })
    addAnnouncement({
      department_id: 2,
      sender_id: coaches[2][1].id,
      title: 'ユニフォームの注文について',
      body: '新しいユニフォームの注文を受け付けます。サイズを月末までに教えてください。',
      ago: 6 * DAY,
      readRate: 0.9,
    })
    addAnnouncement({
      department_id: null,
      sender_id: office2.id,
      title: '年末年始の施設の休み',
      body: '12/29〜1/3 は、市の施設が休みのため、すべての活動を休みます。',
      ago: 10 * DAY,
      readRate: 0.95,
    })
    addAnnouncement({
      department_id: 1,
      sender_id: coaches[1][1].id,
      title: '練習試合の結果',
      body: '先週の練習試合は 2 対 1 で勝ちました。みんなよく走りました。',
      ago: 12 * DAY,
      readRate: 0.9,
    })

    // 予定の参加者への連絡（出席と未回答の子とその保護者だけ。欠席の子の家族には届かない）
    const lastSoccer = db.events
      .filter((e) => e.department_id === 1 && e.attendance_required && new Date(e.ends_at) < today)
      .sort((x, y) => new Date(y.starts_at) - new Date(x.starts_at))[0]
    const participantIds = new Set()
    for (const sid of studentsOf(1)) {
      const at1 = db.attendances.find((x) => x.event_id === lastSoccer.id && x.user_id === sid)
      if (at1 && at1.status === 'ABSENT') continue
      participantIds.add(sid)
      guardiansOf(sid).forEach((g) => participantIds.add(g))
    }
    participantIds.delete(coach.id)
    addAnnouncement({
      department_id: 1,
      sender_id: coach.id,
      event_id: lastSoccer.id,
      event_action: 'PARTICIPANTS',
      title: `${root.U.md(lastSoccer.starts_at)} ${lastSoccer.title}：お知らせ`,
      body: '練習が長引いたため、帰りが 19:15 ごろになります。お迎えの方は少し遅めにお願いします。',
      ago: now - new Date(lastSoccer.ends_at) + 10 * MIN,
      readRate: 0.85,
      recipients: [...participantIds],
    })

    // ---- 質問・問い合わせ（qa.md） ----
    // 部門のほかの保護者（デモ用の人を除く）
    const guardiansIn = (deptId) =>
      [...new Set(studentsOf(deptId).flatMap((sid) => guardiansOf(sid)))]
        .filter((id) => !demoIds.has(id))
        .map((id) => db.users[id - 1])
    const soccerG = guardiansIn(1)
    const basketG = guardiansIn(2)
    const trackG = guardiansIn(3)
    // クラブをやめた人（もとはサッカーの保護者）。答える側には「（退会した人）」と出し、書き込めない
    const leftUser = addUser({ family: ['大野', 'おおの'], given: ['和美', 'かずみ'] })
    leftUser.deleted_at = ago(4 * DAY)

    let questionId = 1
    let postId = 1
    /**
     * posts: [書いた人, 本文, 何分前, { mentions, photos, edited(何分前) }]
     * status: OPEN / RESOLVED / WITHDRAWN。resolvedBy: 解決にした人
     */
    function addQuestion(o) {
      const q = {
        id: questionId++,
        department_id: o.department_id,
        asked_by: o.asker.id,
        status: o.status || 'OPEN',
        last_post_side: 'ASKER',
        last_posted_at: null,
        first_answered_at: null,
        resolved_by: null,
        resolved_at: null,
        withdrawn_at: null,
        created_at: ago(o.posts[0][2] * MIN),
      }
      db.questions.push(q)
      for (const [by, body, minAgo, opt = {}] of o.posts) {
        const p = {
          id: postId++,
          question_id: q.id,
          author_id: by.id,
          side: by.id === o.asker.id ? 'ASKER' : 'ANSWERER',
          body,
          created_at: ago(minAgo * MIN),
          edited_at: opt.edited ? ago(opt.edited * MIN) : null,
        }
        db.question_posts.push(p)
        for (const m of opt.mentions || [])
          db.question_post_mentions.push({ post_id: p.id, user_id: m.id })
        ;(opt.photos || []).forEach((label, i) =>
          db.question_images.push({
            id: db.question_images.length + 1,
            post_id: p.id,
            label,
            sort_order: i,
            deleted_at: null,
            deleted_by: null,
          }),
        )
        q.last_post_side = p.side
        q.last_posted_at = p.created_at
        if (p.side === 'ANSWERER' && !q.first_answered_at) q.first_answered_at = p.created_at
      }
      if (q.status === 'RESOLVED') {
        q.resolved_by = (o.resolvedBy || o.asker).id
        q.resolved_at = ago((o.resolvedAgo || o.posts[o.posts.length - 1][2]) * MIN)
      }
      if (q.status === 'WITHDRAWN') q.withdrawn_at = ago(o.withdrawnAgo * MIN)
      return q
    }
    const c1 = coaches[1]
    // サッカー：保護者が聞き、指導者が答え、メンションして続けて聞いた（未回答に戻った）
    addQuestion({
      department_id: 1,
      asker: parent,
      posts: [
        [parent, '明日の練習の持ち物は何ですか？\nさくらは今月から練習に出ています。', 26 * 60],
        [c1[0], '水筒・すねあて・タオルです。ボールはクラブのものを使います。', 25 * 60],
        [parent, '雨の日も同じ持ち物でよいですか？', 50, { mentions: [c1[0]] }],
      ],
    })
    // サッカー：まだだれも答えていない（いちばん長く待たせている）
    addQuestion({
      department_id: 1,
      asker: soccerG[0],
      posts: [
        [
          soccerG[0],
          '友だちを見学に連れて行ってもいいですか？ 小学 2 年生です。',
          2 * 24 * 60 + 90,
        ],
      ],
    })
    // サッカー：写真付きの質問に、デモ用の指導者（山田）が答えた（回答あり。山田さんは自分の回答を直せる）
    addQuestion({
      department_id: 1,
      asker: soccerG[1],
      posts: [
        [soccerG[1], 'このすねあてで大丈夫でしょうか？', 30 * 60, { photos: ['すねあて'] }],
        [
          coach,
          '大丈夫です。足首まで守る形のものなら、どれでも使えます。',
          28 * 60,
          { edited: 27 * 60 },
        ],
      ],
    })
    // サッカー：解決した質問（ここから Q&A を作ってある）
    const soccerResolved = addQuestion({
      department_id: 1,
      asker: soccerG[2],
      status: 'RESOLVED',
      posts: [
        [
          soccerG[2],
          '雨の日の練習はどうなりますか？ 太郎が楽しみにしているので知りたいです。',
          9 * 24 * 60,
        ],
        [
          c1[1],
          '雨の日は、朝 7:00 までに連絡で知らせます。体育館に切り替えることが多いです。',
          9 * 24 * 60 - 40,
        ],
        [soccerG[2], '分かりました、ありがとうございます。', 9 * 24 * 60 - 60],
      ],
    })
    // サッカー：質問した人がクラブをやめた（答える側は書き込めず、解決にはできる）
    addQuestion({
      department_id: 1,
      asker: leftUser,
      posts: [
        [leftUser, '来月から練習を休みます。手続きは要りますか？', 6 * 24 * 60],
        [
          c1[1],
          '休む期間を教えてください。1 か月より長いときは事務局に連絡が要ります。',
          6 * 24 * 60 - 90,
        ],
        [leftUser, '3 か月ほどです。', 5 * 24 * 60],
      ],
    })
    // サッカー：取り下げた質問（受付には出ない）
    addQuestion({
      department_id: 1,
      asker: soccerG[3] || soccerG[0],
      status: 'WITHDRAWN',
      withdrawnAgo: 3 * 24 * 60 - 20,
      posts: [[soccerG[3] || soccerG[0], '練習着の色は決まっていますか？', 3 * 24 * 60]],
    })
    // バスケ：デモ用の保護者が、家庭のことを聞いた（ほかの保護者には見せない）
    addQuestion({
      department_id: 2,
      asker: parent,
      posts: [
        [parent, '大和が膝を少し痛めています。今週の練習は見学だけにしてもよいですか？', 5 * 60],
      ],
    })
    addQuestion({
      department_id: 2,
      asker: basketG[0],
      status: 'RESOLVED',
      resolvedBy: coaches[2][0],
      posts: [
        [basketG[0], 'バスケットシューズのサイズは、少し大きめがよいですか？', 5 * 24 * 60],
        [coaches[2][0], '0.5cm 大きいくらいがちょうどよいです。', 5 * 24 * 60 - 120],
      ],
    })
    // 陸上：デモ用の指導者（山田）が、陸上の保護者として質問した（回答あり）
    addQuestion({
      department_id: 3,
      asker: coach,
      posts: [
        [coach, '冬合宿の保険証のコピーは、いつまでに出せばよいですか？', 2 * 24 * 60],
        [coaches[3][0], '合宿の初日の集合のときに持ってきてください。', 2 * 24 * 60 - 180],
      ],
    })
    addQuestion({
      department_id: 3,
      asker: trackG[0],
      posts: [
        [trackG[0], 'スパイクは何年生から使いますか？', 20 * 60, { mentions: [coaches[3][1]] }],
      ],
    })
    // 問い合わせ（事務局へ）
    addQuestion({
      department_id: null,
      asker: member,
      posts: [
        [member, '凛のアカウントでログインできません。パスワードを忘れたようです。', 3 * 24 * 60],
        [
          office1,
          '保護者の方の「子どものアカウント」の画面から、パスワードを設定し直せます。',
          3 * 24 * 60 - 30,
        ],
      ],
    })
    addQuestion({
      department_id: null,
      asker: parent,
      posts: [[parent, '会費の支払い方法を教えてください。振り込みでもよいですか？', 20 * 60]],
    })
    addQuestion({
      department_id: null,
      asker: coach,
      status: 'RESOLVED',
      posts: [
        [coach, '通知がメールで届きません。設定を確かめる場所はどこですか？', 8 * 24 * 60],
        [office2, '「設定」の通知の欄で、メールをオンにしてください。', 8 * 24 * 60 - 60],
        [coach, '届きました。ありがとうございます。', 8 * 24 * 60 - 120],
      ],
    })
    addQuestion({
      department_id: null,
      asker: basketG[1] || basketG[0],
      posts: [
        [
          basketG[1] || basketG[0],
          '年度の途中で入会できますか？ 知り合いが興味を持っています。',
          9 * 60,
        ],
      ],
    })

    // ---- Q&A ----
    const faqOrder = {}
    function addFaq(deptId, question, answer, by, o = {}) {
      const key = String(deptId)
      faqOrder[key] = (faqOrder[key] ?? -1) + 1
      db.faqs.push({
        id: db.faqs.length + 1,
        department_id: deptId,
        source_question_id: o.source || null,
        question,
        answer,
        published: o.published !== false,
        sort_order: faqOrder[key],
        created_by: by.id,
        created_at: ago((30 - db.faqs.length) * DAY),
        updated_at: ago((30 - db.faqs.length) * DAY),
      })
    }
    addFaq(
      null,
      '会費はいつ払いますか？',
      '年会費は 4 月に、口座振替でお支払いいただきます。途中で入会した方は、入会した月からの分を月割りにします。',
      office1,
    )
    addFaq(
      null,
      '通知が届きません',
      '「設定」の通知の欄で、メールと Web Push がオンになっているかを確かめてください。スマートフォンでは、ホーム画面に追加すると通知が届きます。',
      office1,
    )
    addFaq(
      null,
      '入会・退会の手続きは？',
      '事務局にお問い合わせください。入会は、事務局から招待のメールを送ります。',
      office2,
    )
    addFaq(
      null,
      '会費の口座の変え方',
      '（下書き）口座を変える用紙を事務局で受け取り、記入して出してください。',
      office1,
      { published: false },
    )
    addFaq(
      1,
      '雨の日の練習はどうなりますか？',
      '雨の日は、朝 7:00 までに連絡で知らせます。体育館に切り替えることが多いです。',
      c1[1],
      { source: soccerResolved.id },
    )
    addFaq(
      1,
      '持ち物は何が必要ですか？',
      '水筒・すねあて・タオルです。ボールはクラブのものを使います。',
      coach,
    )
    addFaq(
      1,
      '見学はできますか？',
      'いつでも見学できます。前の日までに、指導者に質問から知らせてください。',
      coach,
    )
    addFaq(
      1,
      '練習試合の送り迎え',
      '（下書き）練習試合の日は、保護者の方の車で送り迎えをお願いすることがあります。',
      coach,
      { published: false },
    )
    addFaq(
      2,
      '体育館シューズは要りますか？',
      'はい。外で使っていない、室内用のバスケットシューズを持ってきてください。',
      coaches[2][0],
    )
    addFaq(
      2,
      '練習の終わりの時刻は？',
      '20:00 に終わります。お迎えは体育館の入口でお願いします。',
      coaches[2][1],
    )
    addFaq(
      3,
      'スパイクの長さは？',
      '競技場では 9mm までです。それより長いものは使えません。',
      coaches[3][0],
    )
    addFaq(
      3,
      '冬の練習の服装は？',
      '動きやすい長袖と、上着を持ってきてください。手袋もあると便利です。',
      coaches[3][1],
    )

    db.demo = {
      office: office1.id,
      coach: coach.id,
      parent: parent.id,
      child: sakura.id,
      member: member.id,
    }
    return db
  }

  function dateOnly(d) {
    const x = new Date(d)
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  }

  root.MockData = { build, PASSWORD, dateOnly }
})(window)
