-- 自分の名前・携帯番号を変える（account.md 9 章）。行の条件は、次のマイグレーションのポリシー。
-- 子どものアカウントか。部門が閉鎖しても、子どもの制限は外さない
CREATE FUNCTION app.is_child() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT FROM public.memberships
    WHERE user_id = app.active_user_id() AND role = 'STUDENT'
  ) OR EXISTS (
    SELECT FROM public.guardian_students WHERE student_id = app.active_user_id()
  )
$$;
--> statement-breakpoint
-- 関数は、作るとだれでも呼べるので、いったん取り上げてから、app_user にだけ渡す
REVOKE EXECUTE ON FUNCTION app.is_child() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.is_child() TO app_user;
--> statement-breakpoint
-- メールアドレス・ログイン ID・やめた日時は変えられない
GRANT UPDATE (family_name, given_name, family_name_kana, given_name_kana, name, name_kana, phone, phone_public, updated_at) ON users TO app_user;
