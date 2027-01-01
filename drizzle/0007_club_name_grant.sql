-- ログイン画面にクラブの名前を出すため、ログイン用のユーザーが読めるようにする（account.md 9 章）。
-- だれでも見られるものなので、名前の列だけにする。代表番号は、DB が断る。
GRANT SELECT (name) ON club_settings TO app_auth;
