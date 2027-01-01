-- ログイン用のユーザー（app_auth）が使えるテーブルと操作（account.md 9 章）。書いていないものは、DB が断る。
-- 登録・パスワードの再設定・子の作成で書くテーブルは、それぞれの機能の PR で足す。
GRANT SELECT ON users, memberships, accounts TO app_auth;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON sessions, rate_limits TO app_auth;
