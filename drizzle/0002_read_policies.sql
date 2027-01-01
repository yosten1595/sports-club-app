ALTER TABLE "club_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "departments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "guardian_students" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "club_settings_select" ON "club_settings" AS PERMISSIVE FOR SELECT TO "app_user" USING ((SELECT app.active_user_id()) IS NOT NULL);--> statement-breakpoint
CREATE POLICY "departments_select" ON "departments" AS PERMISSIVE FOR SELECT TO "app_user" USING ((SELECT app.is_office()) OR ("departments"."closed_at" IS NULL AND (SELECT app.active_user_id()) IS NOT NULL));--> statement-breakpoint
CREATE POLICY "guardian_students_select" ON "guardian_students" AS PERMISSIVE FOR SELECT TO "app_user" USING ((SELECT app.is_office()) OR "guardian_students"."guardian_id" = (SELECT app.active_user_id()) OR "guardian_students"."student_id" = (SELECT app.active_user_id()) OR "guardian_students"."student_id" IN (SELECT app.coached_student_ids()));--> statement-breakpoint
CREATE POLICY "memberships_select" ON "memberships" AS PERMISSIVE FOR SELECT TO "app_user" USING ((SELECT app.is_office()) OR "memberships"."user_id" = (SELECT app.active_user_id()) OR "memberships"."user_id" IN (SELECT app.child_ids()));--> statement-breakpoint
CREATE POLICY "users_select" ON "users" AS PERMISSIVE FOR SELECT TO "app_user" USING ((SELECT app.is_office()) OR "users"."id" = (SELECT app.active_user_id()) OR "users"."id" IN (SELECT app.child_ids()));