/*
 * 「その他」（事務局は「管理」）のメニューと、まだ作っていない画面
 * まだ作っていない画面も、見られる人（allow）は本番の決まりどおりにしておく。
 * 見られない人が URL を直接開くと 404 になる（画面設計書 1.2・1.3）。
 * 画面を作った PR で、ここから消して screens/ に足す。
 */
;(function (root) {
  'use strict'

  const { esc } = root.U
  const S = root.Store
  const UI = root.UI
  const App = root.App

  App.route('/more', {
    title: 'その他',
    allow: (u) => !S.isChild(u),
    render: (ctx) =>
      UI.moreItemsFor(ctx.user)
        .map(
          (g) =>
            `<section class="section">${g.title ? `<h2 class="section-title">${esc(g.title)}</h2>` : ''}<div class="menu-list">${g.items
              .map(
                ([href, icon, label]) =>
                  `<a class="menu-item" href="${href}"><span>${icon}</span>${esc(label)}<span class="chev">›</span></a>`,
              )
              .join('')}</div></section>`,
        )
        .join(''),
  })

  const all = () => true
  const office = (u) => S.isOffice(u)
  const coachOrOffice = (u) => S.isOffice(u) || S.hasRole(u, 'COACH')
  const talkUser = (u) => S.isOffice(u) || S.hasRole(u, 'COACH') || S.hasRole(u, 'GUARDIAN')
  const notChild = (u) => !S.isChild(u)

  const PR = {
    2: '2 つ目の PR（予定：カレンダー・予定の詳細・出欠・施設）',
    3: '3 つ目の PR（連絡）',
    4: '4 つ目の PR（質問・Q&A）',
    5: '5 つ目の PR（トーク）',
    6: '6 つ目の PR（事務局の管理・設定・通知）',
  }

  // [URL, 画面ID, 画面名, PR, 見られる人, 戻るボタン, 範囲の切り替え]
  const LATER = [
    ['/calendar', 'SCR-11', 'カレンダー', 2, all, false, true],
    ['/events/new', 'SCR-13', '予定の登録', 2, coachOrOffice, true],
    ['/events/:id', 'SCR-12', '予定の詳細', 2, all, true],
    ['/events/:id/edit', 'SCR-13', '予定の編集', 2, coachOrOffice, true],
    ['/contacts', 'SCR-14', '連絡先', 2, all, false, true],
    ['/roster', 'SCR-15', '名簿', 2, (u) => S.hasRole(u, 'COACH')],
    ['/places', 'SCR-16', '施設の一覧', 2, coachOrOffice, true],
    ['/places/:id', 'SCR-17', '施設の詳細', 2, coachOrOffice, true],
    ['/admin/places/new', 'SCR-59', '施設の登録', 2, office, true],
    ['/announcements', 'SCR-20', '連絡の一覧', 3, all, false, true],
    ['/announcements/new', 'SCR-22', '連絡の作成', 3, coachOrOffice, true],
    ['/announcements/:id', 'SCR-21', '連絡の詳細', 3, all, true],
    ['/qa', 'SCR-23', '質問・Q&A', 4, notChild, true, true],
    ['/questions/new', 'SCR-24', '質問する', 4, notChild, true],
    ['/questions/:id', 'SCR-24', '質問・問い合わせの詳細', 4, notChild, true],
    ['/faqs/new', 'SCR-25', 'Q&A の作成', 4, coachOrOffice, true],
    ['/talk', 'SCR-30', 'トーク', 5, talkUser],
    ['/talk/search', 'SCR-32', 'ユーザーを探す', 5, talkUser, true],
    ['/talk/favorites', 'SCR-33', 'お気に入り', 5, talkUser, true],
    ['/talk/:id', 'SCR-31', 'トーク', 5, talkUser, true],
    ['/settings', 'SCR-40', '設定', 6, all, true],
    ['/settings/children', 'SCR-41', '子どものアカウント', 6, notChild, true],
    ['/notifications', 'SCR-42', '通知の一覧', 6, all, true],
    ['/admin/departments', 'SCR-51', 'クラブと部門の管理', 6, office, true],
    ['/admin/users', 'SCR-52', 'ユーザーの一覧', 6, office, true],
    ['/admin/users/:id', 'SCR-53', 'ユーザーの詳細', 6, office, true],
    ['/admin/invitations', 'SCR-54', '招待の一覧', 6, office, true],
    ['/admin/role-logs', 'SCR-55', '権限変更の記録', 6, office, true],
    ['/admin/groups', 'SCR-56', 'グループの管理', 6, office, true],
    ['/admin/reports', 'SCR-57', '通報の一覧', 6, office, true],
    ['/admin/reports/:id', 'SCR-58', '通報の詳細', 6, office, true],
    ['/admin/notification-failures', 'SCR-60', '送れなかった通知', 6, office, true],
  ]

  for (const [path, id, name, pr, allow, back, scope] of LATER) {
    App.route(path, {
      title: name,
      allow,
      back: !!back,
      scope: !!scope,
      later: true,
      render: () => `
        <div class="empty">
          <div class="empty-big">🚧</div>
          <p><strong>${esc(id)} ${esc(name)}</strong></p>
          <p>この画面は、${esc(PR[pr])}で作ります。</p>
          <p><a href="${App.homeHash(S.currentUser())}">ホームへ戻る</a></p>
        </div>`,
    })
  }
})(window)
