-- パスワードの再設定で、ログイン用のユーザー（app_auth）が使うものを足す（account.md 9 章）。
-- リンクは、作る・読む・消すだけ。できたリンクの期限や持ち主は変えられない。
GRANT SELECT, INSERT, DELETE ON verifications TO app_auth;
--> statement-breakpoint
-- 変えられるのは、パスワードと変えた日時だけ。だれのものかは変えられない
GRANT UPDATE (password, updated_at) ON accounts TO app_auth;
