-- 招待（事務局だけ。行の条件はポリシー）。送り直し・取り消しで変わる列だけを変えられるようにする。
-- 消すことはできない。登録済みの印（accepted_at）は、登録の機能で、ログイン用のユーザーが付ける。
GRANT SELECT, INSERT ON invitations TO app_user;
--> statement-breakpoint
GRANT UPDATE (token_hash, sent_at, expires_at, revoked_at) ON invitations TO app_user;
