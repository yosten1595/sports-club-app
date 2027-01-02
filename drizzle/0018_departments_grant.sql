-- 部門とクラブの代表番号の管理（事務局だけ。行の条件は、前のマイグレーションのポリシー）。
GRANT INSERT, DELETE ON departments TO app_user;
--> statement-breakpoint
-- 閉鎖の印（closed_at）は、部門の閉鎖の機能で足す
GRANT UPDATE (name, representative_phone, updated_at) ON departments TO app_user;
--> statement-breakpoint
GRANT UPDATE (representative_phone, updated_at) ON club_settings TO app_user;
--> statement-breakpoint
GRANT SELECT ON contact_directory TO app_user;
--> statement-breakpoint
-- 権限変更の記録。部門が使われているかを数えるときにも読む
GRANT SELECT ON role_change_logs TO app_user;
