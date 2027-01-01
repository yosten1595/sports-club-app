/*
 * 質問・問い合わせ・Q&A の操作と決まり（4 つ目の PR）。Store に足す。
 * 決まり：qa.md 2 章・5 章
 * 本番ではサーバーと RLS が確かめる決まり（だれが見られるか・書き込めるか など）も、ここで確かめる。
 * 通知はプロトタイプでは届かないので、「だれに通知するか」を返して画面に出すだけにする。
 */
;(function (root) {
  'use strict'

  const S = root.Store

  const db = () => S.db()
  const nowIso = () => new Date().toISOString()
  const nextId = (rows) => rows.reduce((m, r) => Math.max(m, r.id || 0), 0) + 1
  const byKana = (a, b) => a.name_kana.localeCompare(b.name_kana, 'ja')
  const newest = (a, b) => new Date(b.last_posted_at) - new Date(a.last_posted_at)
  const oldest = (a, b) => new Date(a.last_posted_at) - new Date(b.last_posted_at)

  // ---- 行を読む ----
  const question = (id) => db().questions.find((q) => q.id === id) || null
  const posts = (q) =>
    db()
      .question_posts.filter((p) => p.question_id === q.id)
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || a.id - b.id)
  const post = (id) => db().question_posts.find((p) => p.id === id) || null
  const mentions = (p) =>
    db()
      .question_post_mentions.filter((m) => m.post_id === p.id)
      .map((m) => S.user(m.user_id))
      .filter(Boolean)
  const postImages = (p) =>
    db()
      .question_images.filter((i) => i.post_id === p.id && !i.deleted_at)
      .sort((a, b) => a.sort_order - b.sort_order)
  const hasImages = (q) => posts(q).some((p) => postImages(p).length)

  // ---- だれか（qa.md 1.3・5.5） ----
  const isAsker = (u, q) => q.asked_by === u.id
  /** 答える側のロール：部門の質問はその部門の指導者と事務局、問い合わせは事務局 */
  const answererRole = (u, q) =>
    q.department_id != null
      ? S.isOffice(u) || S.hasRole(u, 'COACH', q.department_id)
      : S.isOffice(u)
  /** 側は「書いた人が質問した人か」で決める（ロールでは決めない。指導者で保護者の人がいるため） */
  const isAnswerer = (u, q) => !isAsker(u, q) && answererRole(u, q)
  const deptClosed = (q) => S.isClosedDept(q.department_id)

  /** 質問した人が今も見られるか（部門の質問は、今その部門の保護者のときだけ。qa.md 5.3） */
  function askerCanSee(q) {
    const a = S.user(q.asked_by)
    if (!a || a.deleted_at) return false
    return q.department_id == null || S.hasRole(a, 'GUARDIAN', q.department_id)
  }
  /** 質問した人が抜けた・やめた：答える側は見られるが、書き込めない（解決にはできる） */
  function askerLeftLabel(q) {
    const a = S.user(q.asked_by)
    if (!a || a.deleted_at) return '（退会した人）'
    if (deptClosed(q)) return '' // 部門ごと閉鎖したので、「抜けた」とは出さない
    if (!askerCanSee(q)) return '（部門を抜けました）'
    return ''
  }

  /**
   * 見られる質問：質問した人（今も見られるとき）・部門の質問はその部門の指導者・事務局。
   * 同じ部門のほかの保護者・ほかの部門の人・子どもには見せない（404）
   */
  function canSeeQuestion(u, q) {
    if (S.isChild(u)) return false
    if (S.canReadRecords(u, q.department_id)) return true // 閉鎖した部門も、事務局は読むだけできる
    if (isAsker(u, q)) return askerCanSee(q)
    if (S.isOffice(u)) return true
    return q.department_id != null && S.hasRole(u, 'COACH', q.department_id)
  }

  // ---- 状態（qa.md 5.4） ----
  /** waiting 未回答 / answered 回答済み / resolved 解決 / withdrawn 取り下げ */
  function stateOf(q) {
    if (q.status === 'RESOLVED') return 'resolved'
    if (q.status === 'WITHDRAWN') return 'withdrawn'
    return q.last_post_side === 'ASKER' ? 'waiting' : 'answered'
  }
  const STATE_LABELS = {
    waiting: '未回答',
    answered: '回答あり',
    resolved: '解決',
    withdrawn: '取り下げ',
  }

  // ---- できること（qa.md 2 章・5.5〜5.11） ----
  /** 書き込める：状態が未回答・回答済み、閉鎖していない部門。答える側は、質問した人が抜けていないとき */
  function postBlock(u, q) {
    if (!canSeeQuestion(u, q)) return 'NOT_FOUND'
    if (!isAsker(u, q) && !isAnswerer(u, q)) return 'FORBIDDEN'
    if (q.status !== 'OPEN') return 'QUESTION_CLOSED'
    if (deptClosed(q)) return 'DEPARTMENT_CLOSED'
    if (isAnswerer(u, q) && !askerCanSee(q)) return 'ASKER_LEFT'
    return null
  }
  const canPost = (u, q) => !postBlock(u, q)
  /** 解決にする：回答が 1 つ以上あるとき。質問した人が抜けていても、答える側は解決にできる */
  const canResolve = (u, q) =>
    canSeeQuestion(u, q) &&
    (isAsker(u, q) || isAnswerer(u, q)) &&
    q.status === 'OPEN' &&
    hasAnswerOrLeft(u, q) &&
    !deptClosed(q)
  /**
   * 解決にできるのは回答が 1 つ以上あるとき。ただし質問した人が抜けた・やめた質問は、
   * 回答がなくても答える側が解決にできる（だれも書き込めず、未回答に残り続けないように。qa.md 5.4）
   */
  const hasAnswerOrLeft = (u, q) => !!q.first_answered_at || (isAnswerer(u, q) && !askerCanSee(q))
  /** 取り下げる：質問した人が、一度も答えてもらう前だけ */
  const canWithdraw = (u, q) =>
    isAsker(u, q) &&
    canSeeQuestion(u, q) &&
    q.status === 'OPEN' &&
    !q.first_answered_at &&
    !deptClosed(q)
  /** その書き込みのあとに、答える側の書き込みがあるか */
  const answeredAfter = (q, p) =>
    posts(q).some((x) => x.side === 'ANSWERER' && new Date(x.created_at) > new Date(p.created_at))
  /**
   * 書き込みを直す：書いた本人だけ。
   * 質問した人の書き込みは、そのあとに答える側の書き込みがないとき（qa.md 5.6）。
   * 回答は、今も答える側で、質問した人が抜けていなければ、解決のあとも直せる（qa.md 5.10）
   */
  function canEditPost(u, q, p) {
    if (p.author_id !== u.id || !canSeeQuestion(u, q) || deptClosed(q)) return false
    if (p.side === 'ASKER') return isAsker(u, q) && q.status === 'OPEN' && !answeredAfter(q, p)
    return isAnswerer(u, q) && askerCanSee(q)
  }
  /** ほかの人の書き込みの写真を消す：事務局だけ（文は直せない） */
  const canDeleteOthersImage = (u, q, p) =>
    S.isOffice(u) && p.author_id !== u.id && canSeeQuestion(u, q) && !deptClosed(q)

  // ---- 質問できる先（qa.md 2 章・5.2） ----
  /** 部門の質問の先：自分が保護者として所属する部門 */
  const askableDepts = (u) =>
    S.isChild(u)
      ? []
      : [...S.deptRoles(u)]
          .filter(([, roles]) => roles.has('GUARDIAN'))
          .map(([id]) => id)
          .sort((a, b) => a - b)
  /** 問い合わせ：事務局と子ども以外 */
  const canInquire = (u) => !S.isOffice(u) && !S.isChild(u)

  // ---- メンション（qa.md 5.8） ----
  const officeUsers = () => db().users.filter((x) => !x.deleted_at && S.isOffice(x))
  const coachesOf = (deptId) =>
    db()
      .users.filter((x) => !x.deleted_at && S.hasRole(x, 'COACH', deptId))
      .sort(byKana)
  /**
   * 選べる人：部門の質問は今その部門の指導者と、その質問にもう書き込んだ事務局の人。
   * 問い合わせは事務局全員。自分と、質問した人は選べない
   */
  function mentionCandidates(u, deptId, q) {
    let list
    if (deptId == null) list = officeUsers()
    else {
      list = coachesOf(deptId)
      if (q) {
        const posted = new Set(posts(q).map((p) => p.author_id))
        for (const o of officeUsers()) if (posted.has(o.id) && !list.includes(o)) list.push(o)
      }
    }
    const askerId = q ? q.asked_by : u.id
    return list.filter((x) => x.id !== u.id && x.id !== askerId).sort(byKana)
  }
  /** 候補に出すロール（名前とロールだけ。電話番号・メールアドレスは出さない） */
  const candidateRole = (x, deptId) =>
    S.isOffice(x) && !(deptId != null && S.hasRole(x, 'COACH', deptId)) ? '事務局' : '指導者'
  /** 書き込みに出す側の文字：「質問した人」「指導者」「事務局」 */
  function sideLabel(q, p) {
    if (p.side === 'ASKER') return '質問した人'
    const a = S.user(p.author_id)
    if (q.department_id != null && a && S.hasRole(a, 'COACH', q.department_id)) return '指導者'
    if (a && S.isOffice(a)) return '事務局'
    return '指導者' // 指導者を外された人の書き込みも残す
  }

  // ---- 通知の宛先（qa.md 5.7。プロトタイプでは画面に出すだけ） ----
  /** 質問した人の書き込み：メンションした人、なければ答える側の全員（部門の指導者・事務局）。書いた本人は除く */
  function askerPostTargets(author, deptId, mentionIds) {
    if (mentionIds.length) return mentionIds.map(S.user)
    const all = deptId == null ? officeUsers() : coachesOf(deptId)
    return all.filter((x) => x.id !== author.id)
  }

  /**
   * 書き込みの通知を作る（本文は入れない。qa.md 5.7・notification.md 5.5）。
   * 質問した人の書き込みは答える側へ（QUESTION）、答える側の書き込みは質問した人へ（ANSWER）とメンションした人へ
   */
  /** 質問した人の書き込みの通知の題名（qa.md 5.7）。最初の書き込みか、続きかで変える */
  function askerPostTitle(q, p) {
    if (firstPost(q).id !== p.id) return '質問に続きがあります'
    return q.department_id == null
      ? '事務局に問い合わせがあります'
      : `${S.department(q.department_id).name}に質問があります`
  }
  function notifyPost(q, p, author, targets) {
    const common = {
      key: `question-post:${p.id}`,
      link: `/questions/${q.id}`,
      body: `${author.name}さんから`,
    }
    const others = (list) => list.filter((x) => x && x.id !== author.id).map((x) => x.id)
    if (p.side === 'ASKER') {
      return S.notify({
        ...common,
        type: 'QUESTION',
        userIds: others(targets),
        title: askerPostTitle(q, p),
      })
    }
    const asker = S.user(q.asked_by)
    S.notify({
      ...common,
      type: 'ANSWER',
      userIds: others([asker]),
      title: '質問に回答がありました',
    })
    S.notify({
      ...common,
      type: 'QUESTION',
      userIds: others(targets.filter((x) => x && x.id !== q.asked_by)),
      title: '質問で呼ばれました',
    })
  }

  // ---- 一覧（qa.md 5.9） ----
  const firstPost = (q) => posts(q)[0] || null
  /** 一覧に出す本文：最初の書き込みの初めの 40 文字（写真だけなら「写真」） */
  function summary(q) {
    const p = firstPost(q)
    const text = p ? p.body.replace(/\s+/g, ' ').trim() : ''
    if (!text) return '写真'
    const chars = Array.from(text)
    return chars.length > 40 ? `${chars.slice(0, 40).join('')}…` : text
  }
  /** 自分がメンションされた未回答の質問か */
  const mentionsMe = (u, q) =>
    stateOf(q) === 'waiting' && posts(q).some((p) => mentions(p).some((m) => m.id === u.id))

  /** 自分の質問・自分の問い合わせ（取り下げも「取り下げ」の印で出す） */
  const myQuestions = (u) =>
    db()
      .questions.filter((q) => isAsker(u, q) && askerCanSee(q))
      .sort(newest)

  /** 受付で見る部門：指導者は自分が指導者の部門、事務局は閉鎖していない全部門 */
  function inboxDeptIds(u) {
    if (S.isOffice(u)) return S.activeDepartments().map((d) => d.id)
    return [...S.deptRoles(u)].filter(([, r]) => r.has('COACH')).map(([id]) => id)
  }
  const canUseInbox = (u) => inboxDeptIds(u).length > 0
  /** 並び：未回答は待たせている時間が長い順、回答済み・解決は新しい順 */
  function sortByState(list, state) {
    return list.filter((q) => stateOf(q) === state).sort(state === 'waiting' ? oldest : newest)
  }
  /** 質問受付：範囲（all か部門の ID）の部門の質問。自分がした質問と取り下げは出さない */
  function inbox(u, scope, state) {
    let ids = inboxDeptIds(u)
    if (/^\d+$/.test(String(scope))) ids = ids.filter((id) => id === Number(scope))
    const list = db().questions.filter(
      (q) => q.department_id != null && ids.includes(q.department_id) && !isAsker(u, q),
    )
    return sortByState(list, state)
  }
  /** 閉鎖した部門の質問（記録）：状態で分けず、新しい順に全部。取り下げは受付と同じく出さない（UC-QA-08） */
  const recordQuestions = (u, deptId) =>
    S.canReadRecords(u, deptId)
      ? db()
          .questions.filter((q) => q.department_id === deptId && q.status !== 'WITHDRAWN')
          .sort(newest)
      : []
  /** 問い合わせ受付（事務局だけ） */
  const officeInbox = (u, state) =>
    S.isOffice(u)
      ? sortByState(
          db().questions.filter((q) => q.department_id == null),
          state,
        )
      : []
  /** 受付の未回答の数（タブと「その他」のメニューに出す） */
  function waitingCounts(u) {
    const inboxN = canUseInbox(u) ? inbox(u, 'all', 'waiting').length : 0
    const officeN = officeInbox(u, 'waiting').length
    return { inbox: inboxN, office: officeN, total: inboxN + officeN }
  }

  // ---- 入力の決まり（qa.md 5.1） ----
  function validatePost(f) {
    const err = {}
    const n = S.charCount(f.body)
    if (!n && !f.photo) err.body = '本文か写真のどちらかを入れてください'
    else if (n > 2000) err.body = '本文を 2000 文字以内で入力してください'
    return err
  }
  function checkMentions(u, deptId, q, ids) {
    const ok = new Set(mentionCandidates(u, deptId, q).map((x) => x.id))
    return ids.every((id) => ok.has(id))
  }

  // ---- 書き込みを作る（本番では専用の DB の関数が、質問をロックしてから行う） ----
  function insertPost(q, u, f) {
    const p = {
      id: nextId(db().question_posts),
      question_id: q.id,
      author_id: u.id,
      side: isAsker(u, q) ? 'ASKER' : 'ANSWERER', // 側は画面から受け取らない
      body: f.body,
      created_at: nowIso(),
      edited_at: null,
    }
    db().question_posts.push(p)
    for (const id of f.mentionIds || [])
      db().question_post_mentions.push({ post_id: p.id, user_id: id })
    if (f.photo) addDemoImage(p)
    q.last_post_side = p.side
    q.last_posted_at = p.created_at
    if (p.side === 'ANSWERER' && !q.first_answered_at) q.first_answered_at = p.created_at
    return p
  }
  function addDemoImage(p) {
    db().question_images.push({
      id: nextId(db().question_images),
      post_id: p.id,
      label: '見本の写真',
      sort_order: postImages(p).length,
      deleted_at: null,
      deleted_by: null,
    })
  }

  /** 質問する・問い合わせる（deptId が null なら問い合わせ） */
  function createQuestion(u, f) {
    if (f.department_id == null ? !canInquire(u) : !askableDepts(u).includes(f.department_id))
      return { error: 'FORBIDDEN' }
    const err = validatePost(f)
    if (Object.keys(err).length) return { error: 'VALIDATION_ERROR', fields: err }
    if (!checkMentions(u, f.department_id, null, f.mentionIds))
      return { error: 'VALIDATION_ERROR', fields: { mention: '選べない人が入っています' } }
    const q = {
      id: nextId(db().questions),
      department_id: f.department_id,
      asked_by: u.id,
      status: 'OPEN',
      last_post_side: 'ASKER',
      last_posted_at: nowIso(),
      first_answered_at: null,
      resolved_by: null,
      resolved_at: null,
      withdrawn_at: null,
      created_at: nowIso(),
    }
    db().questions.push(q)
    const p = insertPost(q, u, f)
    const notified = askerPostTargets(u, q.department_id, f.mentionIds)
    notifyPost(q, p, u, notified)
    S.save()
    return { question: q, notified }
  }

  /** 続けて書き込む・答える。resolve：「解決にして送る」 */
  function addPost(u, q, f) {
    const block = postBlock(u, q)
    if (block) return { error: block }
    const err = validatePost(f)
    if (Object.keys(err).length) return { error: 'VALIDATION_ERROR', fields: err }
    if (!checkMentions(u, q.department_id, q, f.mentionIds))
      return { error: 'VALIDATION_ERROR', fields: { mention: '選べない人が入っています' } }
    // 質問した人の「解決にして送る」は、回答が 1 つ以上あるときだけ（答える側は自分の回答で満たす）
    if (f.resolve && isAsker(u, q) && !q.first_answered_at) return { error: 'NOT_ANSWERED' }
    const p = insertPost(q, u, f)
    if (f.resolve) resolveRow(q, u)
    S.save()
    const notified =
      p.side === 'ASKER'
        ? askerPostTargets(u, q.department_id, f.mentionIds)
        : [S.user(q.asked_by), ...f.mentionIds.map(S.user)]
    notifyPost(q, p, u, p.side === 'ASKER' ? notified : f.mentionIds.map(S.user))
    return { post: p, notified }
  }

  /**
   * 書き込みを直す（本文・写真を消す）。メンション・質問先は直せない。
   * 回答を直したら、質問した人に通知する（写真を消すだけでも）
   */
  function editPost(u, q, p, f) {
    if (!canEditPost(u, q, p)) {
      if (p.side === 'ASKER' && answeredAfter(q, p)) return { error: 'ALREADY_ANSWERED' }
      return { error: 'FORBIDDEN' }
    }
    const remaining = postImages(p).filter((i) => !(f.deleteImageIds || []).includes(i.id))
    const err = validatePost({ body: f.body, photo: remaining.length > 0 })
    if (Object.keys(err).length) return { error: 'VALIDATION_ERROR', fields: err }
    let changed = f.body !== p.body
    for (const id of f.deleteImageIds || []) {
      const img = db().question_images.find((i) => i.id === id && i.post_id === p.id)
      if (img && !img.deleted_at) {
        img.deleted_at = nowIso()
        img.deleted_by = u.id
        changed = true
      }
    }
    if (!changed) return { unchanged: true }
    p.body = f.body
    p.edited_at = nowIso()
    if (p.side === 'ANSWERER')
      S.notify({
        type: 'ANSWER',
        key: `question-post-edit:${p.id}:${p.edited_at}`,
        userIds: [q.asked_by].filter((id) => id !== u.id),
        title: '回答が直されました',
        body: `${u.name}さんから`,
        link: `/questions/${q.id}`,
      })
    S.save()
    return { notified: p.side === 'ANSWERER' ? [S.user(q.asked_by)] : [] }
  }

  /** 事務局が、ほかの人の書き込みの写真を消す（直した印は付けず、通知もしない） */
  function deleteOthersImage(u, q, p, imageId) {
    if (!canDeleteOthersImage(u, q, p)) return false
    const img = db().question_images.find((i) => i.id === imageId && i.post_id === p.id)
    if (!img || img.deleted_at) return false
    img.deleted_at = nowIso()
    img.deleted_by = u.id
    S.save()
    return true
  }

  function resolveRow(q, u) {
    q.status = 'RESOLVED'
    q.resolved_by = u.id
    q.resolved_at = nowIso()
  }
  function resolve(u, q) {
    if (q.status !== 'OPEN') return { error: 'QUESTION_CLOSED' }
    if (!hasAnswerOrLeft(u, q)) return { error: 'NOT_ANSWERED' }
    if (!canResolve(u, q)) return { error: 'FORBIDDEN' }
    resolveRow(q, u)
    S.save()
    return {}
  }
  function withdraw(u, q) {
    if (q.status !== 'OPEN') return { error: 'QUESTION_CLOSED' }
    if (q.first_answered_at) return { error: 'ALREADY_ANSWERED' }
    if (!canWithdraw(u, q)) return { error: 'FORBIDDEN' }
    q.status = 'WITHDRAWN'
    q.withdrawn_at = nowIso()
    S.save()
    return {}
  }

  // ---- Q&A（qa.md 5.12・5.13） ----
  const faq = (id) => db().faqs.find((x) => x.id === id) || null
  /** 見られる範囲：全体は子ども以外の在籍中の大人、部門は事務局とその部門の人（生徒を除く） */
  const canSeeFaqScope = (u, deptId) =>
    !S.isChild(u) &&
    (deptId == null || S.visibleDeptIds(u).includes(deptId) || S.canReadRecords(u, deptId))
  /** 作る・直す：全体は事務局、部門は事務局とその部門の指導者。閉鎖した部門は、だれも変えられない */
  const canEditFaqScope = (u, deptId) =>
    !S.isClosedDept(deptId) && (S.isOffice(u) || (deptId != null && S.hasRole(u, 'COACH', deptId)))
  /** 下書きを読める：編集できる人と、閉鎖した部門の記録を読む事務局 */
  const canReadDraft = (u, deptId) => canEditFaqScope(u, deptId) || S.canReadRecords(u, deptId)
  const editableFaqScopes = (u) => {
    if (S.isOffice(u)) return [null, ...S.activeDepartments().map((d) => d.id)]
    return inboxDeptIds(u)
  }
  /** 範囲の Q&A。下書きは編集できる人（と、記録を読む事務局）だけ。並び順、同じなら古い順 */
  function faqsIn(u, deptId) {
    if (!canSeeFaqScope(u, deptId)) return []
    const draft = canReadDraft(u, deptId)
    return db()
      .faqs.filter((x) => x.department_id === deptId && (x.published || draft))
      .sort(
        (a, b) => a.sort_order - b.sort_order || new Date(a.created_at) - new Date(b.created_at),
      )
  }
  const canSeeFaq = (u, x) =>
    canSeeFaqScope(u, x.department_id) && (x.published || canReadDraft(u, x.department_id))
  /** その質問から作った Q&A（答える側にだけ「Q&A に載せました」と出す） */
  const faqsFromQuestion = (q) => db().faqs.filter((x) => x.source_question_id === q.id)
  /** Q&A に載せる：答える側で、回答のある質問（回答済み・解決） */
  const canMakeFaqFrom = (u, q) =>
    isAnswerer(u, q) &&
    !!q.first_answered_at &&
    q.status !== 'WITHDRAWN' &&
    !deptClosed(q) &&
    canEditFaqScope(u, q.department_id)
  /** もとの質問から写す文：最初の質問の本文と、答える側の書き込みの本文（古い順に空行でつなぐ）。名前・写真は写さない */
  function faqDraftFrom(q) {
    const list = posts(q)
    const first = list[0]
    return {
      question: Array.from((first ? first.body : '').replace(/\s+/g, ' ').trim())
        .slice(0, 200)
        .join(''),
      answer: list
        .filter((p) => p.side === 'ANSWERER' && p.body.trim())
        .map((p) => p.body.trim())
        .join('\n\n'),
    }
  }
  function validateFaq(f) {
    const err = {}
    if (f.department_id === undefined) err.scope = '範囲を選んでください'
    const qn = S.charCount(f.question)
    if (!qn || qn > 200 || /\n/.test(f.question))
      err.question = '質問を 200 文字以内で入力してください'
    const an = S.charCount(f.answer)
    if (!an || an > 2000) err.answer = '答えを 2000 文字以内で入力してください'
    return err
  }
  function createFaq(u, f) {
    if (!canEditFaqScope(u, f.department_id)) return { error: 'FORBIDDEN' }
    if (f.source_question_id) {
      const q = question(f.source_question_id)
      if (!q || !canSeeQuestion(u, q)) return { error: 'NOT_FOUND' }
      if (q.department_id !== f.department_id) return { error: 'VALIDATION_ERROR' }
      if (!q.first_answered_at) return { error: 'NOT_ANSWERED' }
    }
    const same = db().faqs.filter((x) => x.department_id === f.department_id)
    const x = {
      id: nextId(db().faqs),
      department_id: f.department_id,
      source_question_id: f.source_question_id || null,
      question: f.question,
      answer: f.answer,
      published: !!f.published,
      sort_order: same.reduce((m, y) => Math.max(m, y.sort_order), -1) + 1, // 同じ範囲の一番下
      created_by: u.id,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    db().faqs.push(x)
    S.save()
    return { faq: x }
  }
  function updateFaq(u, x, f) {
    if (!canEditFaqScope(u, x.department_id)) return { error: 'FORBIDDEN' }
    x.question = f.question
    x.answer = f.answer
    x.published = !!f.published
    x.updated_at = nowIso()
    S.save()
    return { faq: x }
  }
  /** 上へ・下へ：同じ範囲の隣の Q&A と並び順を入れ替える。端なら何もしない */
  function moveFaq(u, x, dir) {
    if (!canEditFaqScope(u, x.department_id)) return false
    const list = faqsIn(u, x.department_id)
    const i = list.indexOf(x)
    const j = dir === 'up' ? i - 1 : i + 1
    if (i < 0 || j < 0 || j >= list.length) return false
    const y = list[j]
    // 並び順が同じ値のときも入れ替わるように、並びを振り直してから入れ替える
    list.forEach((z, k) => (z.sort_order = k))
    x.sort_order = j
    y.sort_order = i
    S.save()
    return true
  }
  function deleteFaq(u, x) {
    if (!canEditFaqScope(u, x.department_id)) return false
    db().faqs.splice(db().faqs.indexOf(x), 1)
    S.save()
    return true
  }

  Object.assign(S, {
    question,
    posts,
    post,
    mentions,
    postImages,
    hasImages,
    isAsker,
    isAnswerer,
    deptClosed,
    askerCanSee,
    askerLeftLabel,
    canSeeQuestion,
    stateOf,
    STATE_LABELS,
    postBlock,
    canPost,
    canResolve,
    canWithdraw,
    canEditPost,
    canDeleteOthersImage,
    askableDepts,
    canInquire,
    mentionCandidates,
    candidateRole,
    sideLabel,
    summary,
    mentionsMe,
    myQuestions,
    inboxDeptIds,
    canUseInbox,
    inbox,
    recordQuestions,
    officeInbox,
    waitingCounts,
    validatePost,
    createQuestion,
    addPost,
    askerPostTitle,
    editPost,
    deleteOthersImage,
    resolveQuestion: resolve,
    withdrawQuestion: withdraw,
    faq,
    canSeeFaqScope,
    canEditFaqScope,
    editableFaqScopes,
    faqsIn,
    canSeeFaq,
    faqsFromQuestion,
    canMakeFaqFrom,
    faqDraftFrom,
    validateFaq,
    createFaq,
    updateFaq,
    moveFaq,
    deleteFaq,
  })
})(window)
