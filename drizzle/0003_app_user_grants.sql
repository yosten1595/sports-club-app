-- app_user が使えるテーブルと操作。書いていないものは、DB が断る。
-- 今は「読む」だけ。「書く」は、それぞれの機能の PR で、ポリシーと一緒に足す。
GRANT SELECT ON club_settings, guardian_students, memberships, users TO app_user;
--> statement-breakpoint
-- 代表番号（representative_phone）だけは渡さない。見てよい人には contact_directory で見せる（calendar-contacts.md 9 章）
GRANT SELECT (id, name, sort_order, created_at, updated_at, closed_at) ON departments TO app_user;
