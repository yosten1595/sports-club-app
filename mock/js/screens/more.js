/*
 * 「その他」（事務局は「管理」）のメニュー（画面設計書 1.5）。スマートフォンの下のタブから開く。
 */
;(function (root) {
  'use strict'

  const { esc, icon } = root.U
  const S = root.Store
  const UI = root.UI
  const App = root.App

  App.route('/more', {
    title: (u) => (S.isOffice(u) ? '管理' : 'その他'),
    allow: (u) => !S.isChild(u),
    render: (ctx) =>
      UI.moreItemsFor(ctx.user)
        .map(
          (g) =>
            `<section class="section">${g.title ? `<h2 class="section-title">${esc(g.title)}</h2>` : ''}<div class="menu-list">${g.items
              .map(
                ([href, name, label]) =>
                  `<a class="menu-item" href="${ctx.menuHref(href)}"><span>${icon(name)}</span><span class="menu-label">${UI.wrapLabel(label)}</span>${href === '#/qa' ? UI.qaCount(ctx.user) : ''}<span class="chev">›</span></a>`,
              )
              .join('')}</div></section>`,
        )
        .join(''),
  })
})(window)
