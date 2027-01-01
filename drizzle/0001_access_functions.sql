-- ポリシーの中で「ログイン中の人はだれか・何ができるか」を調べる関数（account.md 9 章・organization.md 9 章）。
-- ・SECURITY DEFINER：作った人（DB の持ち主）の権限で動く。memberships のポリシーが memberships を読んで、
--   自分自身を呼び続けるのを防ぐ。
-- ・SET search_path = ''：同じ名前の偽のテーブルを読まされないように、テーブルは必ず public. を付けて書く。
-- ・どの関数も、ログイン中の人の分だけを返す。だれの分かを引数で選べるようにしない。
CREATE SCHEMA app;
--> statement-breakpoint
-- ログイン中の人の ID。ID を伝えていない・クラブをやめた人なら NULL（ほかの関数とポリシーは、すべてこれを通す）。
-- 接続を使い回すと、前のトランザクションの設定は NULL ではなく空の文字になるので、NULLIF で NULL に直す。
CREATE FUNCTION app.active_user_id() RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.id
  FROM public.users u
  JOIN public.memberships m ON m.user_id = u.id AND m.role = 'CLUB_MEMBER'
  WHERE u.id = NULLIF(pg_catalog.current_setting('app.user_id', true), '')::bigint
    AND u.deleted_at IS NULL
$$;
--> statement-breakpoint
-- 事務局か
CREATE FUNCTION app.is_office() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT FROM public.memberships
    WHERE user_id = app.active_user_id() AND role = 'OFFICE'
  )
$$;
--> statement-breakpoint
-- 自分の子
CREATE FUNCTION app.child_ids() RETURNS SETOF bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT student_id FROM public.guardian_students WHERE guardian_id = app.active_user_id()
$$;
--> statement-breakpoint
-- 自分が指導者をしている、閉鎖していない部門の生徒
CREATE FUNCTION app.coached_student_ids() RETURNS SETOF bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT student.user_id
  FROM public.memberships coach
  JOIN public.departments d ON d.id = coach.department_id AND d.closed_at IS NULL
  JOIN public.memberships student ON student.department_id = d.id AND student.role = 'STUDENT'
  WHERE coach.user_id = app.active_user_id() AND coach.role = 'COACH'
$$;
--> statement-breakpoint
-- 関数は、作るとだれでも呼べるので、いったん取り上げてから、app_user にだけ渡す
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA app FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA app TO app_user;
--> statement-breakpoint
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO app_user;
