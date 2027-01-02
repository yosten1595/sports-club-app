-- 招待からの登録で、ログイン用のユーザー（app_auth）が使うものを足す（account.md 9 章）。
-- 作る（INSERT）ことはできるが、できた行を変える・消すことはできない。例外は、下の 2 つの列だけ。
GRANT INSERT ON users, accounts, memberships TO app_auth;
--> statement-breakpoint
GRANT SELECT, INSERT ON guardian_students TO app_auth;
--> statement-breakpoint
-- 権限変更の記録は、追加だけ。読むこともできない（organization.md 5.6）
GRANT INSERT ON role_change_logs TO app_auth;
--> statement-breakpoint
-- 代表番号（representative_phone）は渡さない
GRANT SELECT (id, name, closed_at) ON departments TO app_auth;
--> statement-breakpoint
-- 変えられるのは、登録済みの印だけ
GRANT SELECT, UPDATE (accepted_at) ON invitations TO app_auth;
--> statement-breakpoint
-- PostgreSQL は、行をロックするのにも UPDATE の権限を求める。結び付ける保護者の行をロックするために、害のない列だけを渡す
GRANT UPDATE (updated_at) ON users TO app_auth;
