/*
 * ダミーデータ（DB の代わり）
 * テーブルの形は docs/04_er_diagram.md に合わせている（列は、画面に要るものだけ）。
 *   club_settings / departments / users / memberships / guardian_students
 *   places / place_images / place_statuses / place_status_logs / place_notes / events / attendances
 *   announcements / announcement_recipients / announcement_images
 *   questions / question_posts / question_post_mentions / question_images / faqs
 *   conversations / conversation_members / messages / message_images / favorites / reports / report_actions
 *   notification_settings / notifications / notification_deliveries / push_subscriptions / password_resets / role_change_logs / invitations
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
      conversations: [],
      conversation_members: [],
      messages: [],
      message_images: [],
      favorites: [],
      reports: [],
      report_actions: [], // 通報への対応の記録（追加だけ）
      notification_settings: [],
      notifications: [], // ダミーの通知は store-notify.js が、作ったデータから作る
      notification_deliveries: [], // 送れなかった送る先だけを、store-moderation.js が作る
      push_subscriptions: [],
      password_resets: [],
      role_change_logs: [],
      invitations: [], // 招待・閉鎖した部門・権限変更の記録のダミーは store-admin.js が足す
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
    const memberAdults = []
    for (let i = 0; i < 9; i++) {
      const adult = addUser({ family: nextFamily(), given: pick(ADULT_GIVEN) })
      memberAdults.push(adult)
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
    // サッカー：まだ答えないうちに、質問した人がクラブをやめた（答える側は書き込めないが、回答がなくても解決にできる）
    addQuestion({
      department_id: 1,
      asker: leftUser,
      posts: [[leftUser, '来月から練習を休みます。手続きは要りますか？', 6 * 24 * 60]],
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

    // ---- トーク（message.md） ----
    // timeline は古い順に並べる。メッセージの ID は増える順なので、入った時点の最後の ID で見える範囲を分けられる
    const H = 60
    const D = 24 * 60
    let conversationId = 1
    let messageId = 1
    /**
     * o: { type, name, createdBy, timeline, unread: { [userId]: 残す未読の数 }, modes: { [userId]: 知らせ方 } }
     * timeline の要素：
     *   { create: 作った人, members: [...], at }  … グループを作る（GROUP_CREATED。最初のメンバーは全部見える）
     *   { add: [...], by, at }                     … 追加（入った時点の最後の ID から見える。MEMBER_ADDED）
     *   { remove: 人, by, at }                     … 外す（MEMBER_REMOVED）
     *   { from: 人, text, at, photos, retracted, hidden, hiddenBy } … ふつうのメッセージ（retracted・hidden は何分前）
     * at は何分前
     */
    function addTalk(o) {
      const c = {
        id: conversationId++,
        type: o.type,
        name: o.name || null,
        direct_key: null,
        created_by: null,
        created_at: null,
        last_message_at: null,
        deleted_at: null,
      }
      db.conversations.push(c)
      const rows = new Map()
      const lastId = () => {
        const list = db.messages.filter((m) => m.conversation_id === c.id)
        return list.length ? list[list.length - 1].id : 0
      }
      const join = (person, at, after) => {
        const r = {
          conversation_id: c.id,
          user_id: person.id,
          joined_at: ago(at * MIN),
          joined_after_message_id: after,
          last_read_message_id: null,
          left_at: null,
          notify_mode: null,
        }
        db.conversation_members.push(r)
        rows.set(person.id, r)
      }
      const push = (sender, kind, body, at, opt = {}) => {
        const m = {
          id: messageId++,
          conversation_id: c.id,
          sender_id: sender.id,
          kind,
          body,
          created_at: ago(at * MIN),
          retracted_at: opt.retracted != null ? ago(opt.retracted * MIN) : null,
          hidden_at: opt.hidden != null ? ago(opt.hidden * MIN) : null,
          hidden_by: opt.hiddenBy ? opt.hiddenBy.id : null,
        }
        db.messages.push(m)
        ;(opt.photos || []).forEach((label, i) =>
          db.message_images.push({
            id: db.message_images.length + 1,
            message_id: m.id,
            label,
            sort_order: i,
          }),
        )
        c.last_message_at = m.created_at
        return m
      }
      if (o.type === 'DIRECT') {
        const [a, b] = o.people
        c.direct_key = `${Math.min(a.id, b.id)}_${Math.max(a.id, b.id)}`
        c.created_by = a.id
        const opened = (o.openedAt ?? o.timeline[0].at) + 1
        c.created_at = ago(opened * MIN)
        c.last_message_at = c.created_at
        join(a, opened, 0)
        join(b, opened, 0)
      }
      const made = {}
      for (const t of o.timeline) {
        if (t.create) {
          c.created_by = t.create.id
          c.created_at = ago(t.at * MIN)
          c.updated_at = c.created_at
          for (const p of t.members) join(p, t.at, 0)
          push(t.create, 'GROUP_CREATED', `${t.create.name}さんがグループを作りました`, t.at)
        } else if (t.add) {
          const after = lastId()
          for (const p of t.add) join(p, t.at, after)
          const names = t.add.map((p) => `${p.name}さん`)
          const text =
            names.length > 3
              ? `${names.slice(0, 2).join('、')} ほか ${names.length - 2} 人がグループに入りました`
              : `${names.join('、')}がグループに入りました`
          push(t.by, 'MEMBER_ADDED', text, t.at)
        } else if (t.remove) {
          rows.get(t.remove.id).left_at = ago(t.at * MIN)
          push(t.by, 'MEMBER_REMOVED', `${t.remove.name}さんがグループから外れました`, t.at)
        } else {
          const m = push(t.from, 'USER', t.text, t.at, t)
          if (t.key) made[t.key] = m
        }
      }
      // 既読の位置：最後まで読んだことにし、unread の数だけ、ほかの人のメッセージを未読に残す
      for (const [userId, r] of rows) {
        if (r.left_at) continue
        const after = c.type === 'GROUP' ? r.joined_after_message_id : 0
        const mine = db.messages.filter((m) => m.conversation_id === c.id && m.id > after)
        const others = mine.filter(
          (m) => m.kind === 'USER' && m.sender_id !== userId && !m.retracted_at && !m.hidden_at,
        )
        const k = (o.unread || {})[userId] || 0
        r.last_read_message_id = k
          ? others[others.length - k].id - 1
          : mine.length
            ? mine[mine.length - 1].id
            : null
        if (o.modes && o.modes[userId]) r.notify_mode = o.modes[userId]
      }
      return { c, made }
    }

    const [, s1, s2, s3] = c1 // サッカーの指導者（c1[0] は山田さん）
    const t1 = coaches[3]
    const b1 = coaches[2]
    // サッカー指導者会：写真・取り消し・山田さんの 24 時間以内のメッセージ（取り消せる）・未読 3
    const coachTalk = addTalk({
      type: 'GROUP',
      name: 'サッカー指導者会',
      timeline: [
        { create: office1, members: [office1, coach, s1, s2, s3], at: 60 * D },
        { from: s1, text: '今年度もよろしくお願いします。', at: 60 * D - 10 },
        {
          from: coach,
          text: 'よろしくお願いします。練習の割り振りは来週決めましょう。',
          at: 60 * D - 30,
        },
        {
          from: s2,
          text: 'グラウンドの南側のゴール、ネットが破れていました。気をつけてください。',
          at: 2 * D,
          photos: ['ゴールのネット'],
        },
        { from: coach, text: '施設の状況に入れておきました。', at: 2 * D - 30 },
        {
          from: office1,
          text: '業者に連絡しました。来週の火曜に直します。',
          at: D + 3 * H,
          key: 'office',
        },
        { from: s3, text: '（間違えて送ったメッセージ）', at: 5 * H, retracted: 5 * H - 2 },
        { from: coach, text: '明日の練習試合、集合は 8:30 でお願いします。', at: 2 * H },
        { from: s1, text: '了解です。ビブスは私が持っていきます。', at: 40 },
        { from: s3, text: '審判の担当はどうしますか？', at: 12 },
        { from: s1, text: '', at: 5, photos: ['対戦表'] },
      ],
      unread: { [coach.id]: 3, [office1.id]: 3 },
    })

    // 保護者会役員：佐藤さん（parent）は 6 日前に入った。入る前のやり取りは見えない。通知はオフ（🔕）
    const officers = [soccerG[0], basketG[0], trackG[0]]
    const officerTalk = addTalk({
      type: 'GROUP',
      name: '保護者会役員',
      timeline: [
        { create: office2, members: [office2, ...officers], at: 90 * D },
        {
          from: soccerG[0],
          text: '前の役員会からの申し送りです。会計は 3 月に締めます。',
          at: 80 * D,
        },
        { from: basketG[0], text: '来年度の役員、どなたか心当たりはありますか？', at: 30 * D },
        { from: trackG[0], text: '佐藤さんにお願いしてはどうでしょう。', at: 29 * D },
        { add: [parent], by: office2, at: 6 * D },
        {
          from: office2,
          text: '佐藤さん、よろしくお願いします。今年度の会計をお願いします。',
          at: 6 * D - 5,
        },
        { from: parent, text: 'よろしくお願いします。', at: 6 * D - 30 },
        {
          from: basketG[0],
          text: '当番を守らない家は、名前を書いて全員に知らせましょう。',
          at: 3 * D,
          hidden: 2 * D,
          hiddenBy: office2,
          key: 'hidden',
        },
        {
          from: soccerG[0],
          text: '役員をやらない家の子は、試合に出さなくていいと思います。',
          at: 2 * D,
          key: 'reported',
        },
        { from: trackG[0], text: 'クリスマス会の買い出しは 23 日にします。', at: 2 * D - 60 },
        { from: basketG[0], text: '次の役員会は 1 月 10 日 19 時からです。', at: 3 * H },
        { from: soccerG[0], text: '参加します。', at: 2 * H },
        { from: trackG[0], text: '少し遅れます。', at: H },
      ],
      unread: { [parent.id]: 3, [office2.id]: 2 },
      modes: { [parent.id]: 'OFF' },
    })
    // 通報：非表示のメッセージは陸上の役員が通報し、事務局が非表示にした（対応済み）。もう 1 つのメッセージは、
    // 佐藤さん（「通報しました」の印）とバスケの役員の 2 人が通報した
    db.reports.push(
      {
        id: 1,
        message_id: officerTalk.made.hidden.id,
        reporter_id: trackG[0].id,
        reason: 'HARASSMENT',
        comment: 'ほかの家庭を責める内容です',
        status: 'RESOLVED',
        context_from_message_id: 0,
        created_at: ago((3 * D - 20) * MIN),
        updated_at: ago((2 * D - 15) * MIN),
      },
      {
        id: 2,
        message_id: officerTalk.made.reported.id,
        reporter_id: parent.id,
        reason: 'OTHER',
        comment: '子どもを試合に出さないという話は困ります',
        status: 'OPEN',
        context_from_message_id: db.conversation_members.find(
          (r) => r.conversation_id === officerTalk.c.id && r.user_id === parent.id,
        ).joined_after_message_id,
        created_at: ago((2 * D - 10) * MIN),
        updated_at: ago((2 * D - 10) * MIN),
      },
      {
        id: 3,
        message_id: officerTalk.made.reported.id,
        reporter_id: basketG[0].id,
        reason: 'HARASSMENT',
        comment: '',
        status: 'OPEN',
        context_from_message_id: 0,
        created_at: ago((2 * D - 40) * MIN),
        updated_at: ago((2 * D - 40) * MIN),
      },
    )

    // 事務局どうし
    addTalk({
      type: 'GROUP',
      name: '事務局',
      timeline: [
        { create: office1, members: [office1, office2], at: 120 * D },
        { from: office2, text: '年会費の口座振替のデータを銀行に出しました。', at: 5 * D },
        { from: office1, text: 'ありがとうございます。', at: 5 * D - 30 },
        { from: office2, text: '中央市民体育館の改修の連絡、来週に送りましょう。', at: D },
      ],
    })

    // 陸上 冬合宿の係：メッセージが多い（最初は新しい 30 件だけ。上の「前のメッセージを読む」で続き）。山田さんは「開くまで 1 件」
    const campLines = [
      [t1[0], '冬合宿の係のグループです。よろしくお願いします。'],
      [trackG[0], 'よろしくお願いします。'],
      [coach, 'よろしくお願いします。翔太の父です。'],
      [t1[1], '宿は去年と同じところを押さえました。'],
      [trackG[1], '部屋割りは学年ごとでよいですか？'],
      [t1[0], 'はい、学年ごとでお願いします。'],
      [office1, '保険の申し込みは事務局でまとめます。'],
      [trackG[0], '助かります。'],
      [coach, 'バスの台数は何台ですか？'],
      [t1[1], '中型を 1 台です。'],
      [trackG[1], '食事のアレルギーの確認表を作りました。'],
      [t1[0], 'ありがとうございます。連絡で配りましょう。'],
      [coach, '確認表は、締め切りを 1 週間前にしてはどうでしょう。'],
      [t1[0], 'そうしましょう。'],
      [trackG[0], 'しおりの下書きができました。'],
      [t1[1], '持ち物に、手袋とカイロを足してください。'],
      [trackG[0], '足しました。'],
      [office1, '保険の申し込みが終わりました。'],
      [coach, '集合場所は競技場の正門でよいですか？'],
      [t1[0], 'はい、正門に 7:30 集合です。'],
      [trackG[1], '雨のときの練習場所はどうしますか？'],
      [t1[1], '宿の体育館を借りられます。'],
      [trackG[0], '保護者の付き添いは何人要りますか？'],
      [t1[0], '2 人お願いしたいです。'],
      [coach, '私が 1 人目で行けます。'],
      [trackG[1], 'もう 1 人は私が行きます。'],
      [t1[0], 'ありがとうございます。決まりですね。'],
      [office1, '付き添いの方の保険も入れておきます。'],
      [trackG[0], 'しおりを印刷しました。'],
      [t1[1], '当日の救急箱は私が持っていきます。'],
      [coach, '行きのバスで配る飲み物を買っておきます。'],
      [t1[0], 'お願いします。'],
      [trackG[1], '出欠の締め切りは明日までです。'],
      [t1[0], 'まだの方は、出欠の欄でお願いします。'],
    ]
    // n 日前の hh:mm が何分前か（夜中の時刻にならないように、夕方から夜に並べる）
    const clockAgo = (n, hh, mm) =>
      Math.round((now - new Date(at(addDays(today, -n), hh, mm))) / MIN)
    const campAt = (i) => clockAgo(19 - Math.floor(i / 2), 19 + (i % 2), 10 * (i % 5))
    addTalk({
      type: 'GROUP',
      name: '陸上 冬合宿の係',
      timeline: [
        {
          create: office1,
          members: [office1, t1[0], t1[1], coach, trackG[0], trackG[1]],
          at: clockAgo(20, 18, 0),
        },
        ...campLines.slice(0, 6).map(([from, text], i) => ({ from, text, at: campAt(i) })),
        // 一度入れた人を外した（お知らせが残る）
        ...(trackG[2]
          ? [
              { add: [trackG[2]], by: office1, at: clockAgo(17, 20, 40) },
              { remove: trackG[2], by: office1, at: clockAgo(17, 20, 45) },
            ]
          : []),
        ...campLines.slice(6).map(([from, text], i) => ({
          from,
          text,
          at: campAt(i + 6),
        })),
      ],
      unread: { [coach.id]: 2 },
      modes: { [coach.id]: 'UNTIL_OPEN' },
    })

    // 個別メッセージ：佐藤さん（保護者）⇔ 山田さん（指導者）。写真・佐藤さんの 30 分前のメッセージ（取り消せる）・佐藤さんに未読 1
    addTalk({
      type: 'DIRECT',
      people: [parent, coach],
      timeline: [
        { from: parent, text: '山田コーチ、来週の土曜は法事のため、さくらは休みます。', at: 3 * D },
        {
          from: coach,
          text: '分かりました。出欠の欄で「欠席」にしておいてください。',
          at: 3 * D - 20,
        },
        {
          from: coach,
          text: 'グラウンドに水筒の忘れ物がありました。さくらさんのものでしょうか？',
          at: 50,
          photos: ['水筒'],
        },
        { from: parent, text: 'そうです！すみません、明日取りに行きます。', at: 30 },
        { from: coach, text: '練習のときに渡しますね。', at: 10 },
      ],
      unread: { [parent.id]: 1 },
    })
    // 佐藤さん ⇔ バスケの指導者
    addTalk({
      type: 'DIRECT',
      people: [parent, b1[0]],
      timeline: [
        { from: parent, text: '大和の膝の具合ですが、今週は見学にさせてください。', at: 2 * D },
        { from: b1[0], text: '承知しました。無理をしないようにしましょう。', at: 2 * D - 45 },
      ],
    })
    // 佐藤さん ⇔ クラブをやめた人：前のやり取りは読めるが、送れない（名前は「（退会した人）」）
    addTalk({
      type: 'DIRECT',
      people: [parent, leftUser],
      timeline: [
        { from: leftUser, text: '来月の当番、代わってもらえますか？', at: 12 * D },
        { from: parent, text: 'いいですよ。第 2 土曜ですね。', at: 12 * D - 60 },
        { from: leftUser, text: 'ありがとうございます！', at: 12 * D - 70 },
      ],
    })
    // 山田さん ⇔ 部門の所属がなくなった人（今は部門なしの会員）：読めるが、送れない
    addTalk({
      type: 'DIRECT',
      people: [coach, memberAdults[2]],
      timeline: [
        {
          from: memberAdults[2],
          text: '今年度で保護者の当番を終わります。お世話になりました。',
          at: 40 * D,
        },
        { from: coach, text: 'こちらこそ、ありがとうございました。', at: 40 * D - 30 },
      ],
    })
    // 事務局（中村さん）⇔ 山田さん：山田さんに未読 1
    addTalk({
      type: 'DIRECT',
      people: [office1, coach],
      timeline: [
        { from: coach, text: '第二体育館の照明が切れています。', at: 2 * D + 2 * H },
        { from: office1, text: '業者に連絡します。', at: 2 * D + H },
        { from: office1, text: '照明の修理は 1 月 8 日に来るそうです。', at: 4 * H },
      ],
      unread: { [coach.id]: 1 },
    })
    // 山田さん ⇔ バスケの指導者
    addTalk({
      type: 'DIRECT',
      people: [coach, b1[0]],
      timeline: [
        { from: b1[0], text: '来月の合同練習、体育館の半分を使えますか？', at: 9 * D },
        { from: coach, text: '使えます。時間は 9 時からでどうでしょう。', at: 9 * D - 120 },
      ],
    })
    // 佐藤さん ⇔ 事務局（中村さん）：開いただけで 1 通もない（トーク一覧には出さない）
    addTalk({ type: 'DIRECT', people: [parent, office1], openedAt: D, timeline: [] })

    // 通報への対応（SCR-58）を確かめるトーク：デモ用でない 2 人の個別メッセージ。
    // 通報の前に取り消したもの・後に取り消したもの・前後 5 件の外のものを含む
    const [quarrelA, quarrelB] = [soccerG[1], basketG[1]]
    const quarrel = addTalk({
      type: 'DIRECT',
      people: [quarrelB, quarrelA],
      timeline: [
        { from: quarrelB, text: '来月の当番表を作りました。確認をお願いします。', at: 4 * D },
        { from: quarrelA, text: '見ました。うちの回数が多くないですか？', at: 4 * D - 20 },
        { from: quarrelB, text: 'くじで決めたので、そのままにしています。', at: 4 * D - 30 },
        {
          from: quarrelA,
          text: '（間違えて、ほかの子の名前を書いたメッセージ）',
          at: 4 * D - 40,
          retracted: 4 * D - 42,
        },
        { from: quarrelB, text: '変えたい週があれば、教えてください。', at: 4 * D - 50 },
        { from: quarrelA, text: '前の当番表のほうがよかったです。', at: 4 * D - 60 },
        {
          from: quarrelA,
          text: 'どうせ何も考えていないのでしょう。もう任せられません。',
          at: D + 5 * H,
          key: 'reported',
        },
        { from: quarrelB, text: 'そういう言い方はやめてください。', at: D + 5 * H - 5 },
        {
          from: quarrelA,
          text: '何度でも言います。役員を降りてください。',
          at: D + 5 * H - 10,
          photos: ['当番表'],
          retracted: D + 2 * H,
        },
        { from: quarrelA, text: '返事がないですね。', at: D + 3 * H },
        { from: quarrelB, text: '事務局に相談します。', at: D + H },
        { from: quarrelA, text: '好きにしてください。', at: 20 * H },
        { from: quarrelA, text: '来月の当番には出ません。', at: 10 * H },
      ],
      unread: { [quarrelA.id]: 1 }, // この未読の通知を、送れなかった通知（SCR-60）に使う
    })
    db.reports.push(
      {
        id: 4,
        message_id: quarrel.made.reported.id,
        reporter_id: quarrelB.id,
        reason: 'HARASSMENT',
        comment: '何度も同じことを言われて困っています',
        status: 'IN_PROGRESS',
        context_from_message_id: 0,
        created_at: ago((D + 4 * H) * MIN),
        updated_at: ago(18 * H * MIN),
      },
      // 事務局（中村さん）のメッセージへの通報：中村さんには見えず、もう 1 人の事務局（小島さん）にだけ見える
      {
        id: 5,
        message_id: coachTalk.made.office.id,
        reporter_id: s2.id,
        reason: 'OTHER',
        comment: '直す日は水曜と聞いています。確かめてもらえますか',
        status: 'OPEN',
        context_from_message_id: 0,
        created_at: ago((D + 2 * H) * MIN),
        updated_at: ago((D + 2 * H) * MIN),
      },
    )
    // 対応の記録（古い順）
    const act = (reportId, by, action, at, o = {}) =>
      db.report_actions.push({
        id: db.report_actions.length + 1,
        report_id: reportId,
        actor_id: by.id,
        action,
        to_status: o.to || null,
        message_id: o.message || null,
        note: o.note || null,
        created_at: ago(at * MIN),
      })
    act(1, office2, 'STATUS_CHANGE', 2 * D + H, { to: 'IN_PROGRESS' })
    act(1, office2, 'HIDE_MESSAGE', 2 * D, { message: officerTalk.made.hidden.id })
    act(1, office2, 'NOTE', 2 * D - 10, { note: '本人に電話で話し、書き方に気をつけてもらう' })
    act(1, office2, 'STATUS_CHANGE', 2 * D - 15, { to: 'RESOLVED' })
    act(4, office1, 'STATUS_CHANGE', 18 * H, { to: 'IN_PROGRESS' })

    // お気に入り（本人だけが見られる）。山田さんのお気に入りのやめた人は一覧に出さない
    for (const [who, list] of [
      [parent, [coach, b1[0], office1]],
      [coach, [s1, office1, leftUser]],
      [office1, [coach, office2]],
    ])
      for (const x of list)
        db.favorites.push({ user_id: who.id, favorite_user_id: x.id, created_at: ago(10 * D) })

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
