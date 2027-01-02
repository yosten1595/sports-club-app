# ER図・テーブル定義書

DB：PostgreSQL（開発：Docker Compose / 本番：[技術構成書](05_tech_stack.md) で決める） / データアクセス：Drizzle ORM / マイグレーション：Drizzle Kit

関連：[要件定義書](01_requirements.md) / [機能一覧](02_feature_list.md)

## 1. ER図

テーブルが多いので、領域ごとに 4 つの図に分ける。`users` はすべての図に出てくる。

### 1.1 ユーザー・部門・権限

```mermaid
erDiagram
    club_settings {
        smallint id PK "常に1（1行だけ）"
        varchar name "クラブ名"
        varchar representative_phone "クラブの代表番号 NULL可"
        timestamptz updated_at
    }

    users ||--o{ memberships : "所属する"
    departments ||--o{ memberships : "メンバーを持つ"
    users ||--o{ guardian_students : "保護者として"
    users ||--o{ guardian_students : "生徒として"
    users ||--o{ invitations : "招待する"
    departments ||--o{ invitations : "招待先"
    users ||--o{ role_change_logs : "変更した人・された人"
    users ||--o{ invitations : "結び付ける保護者"
    users ||--|| accounts : "パスワード"
    users ||--o{ sessions : "ログイン中の端末"

    users {
        bigint id PK
        varchar email UK "NULL可（子ども）小文字"
        boolean email_verified "招待から登録したらtrue"
        varchar login_id UK "NULL可（子ども用）小文字"
        varchar family_name "姓"
        varchar given_name "名"
        varchar family_name_kana "姓のふりがな"
        varchar given_name_kana "名のふりがな"
        varchar name "姓 名（表示・検索用）"
        varchar name_kana "ふりがなの姓 名（検索用）"
        varchar phone "携帯番号 NULL可（事務局・指導者）"
        boolean phone_public "連絡先に載せるか"
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at "論理削除"
    }

    departments {
        bigint id PK
        varchar name UK "サッカー部門など"
        varchar representative_phone "代表番号 NULL可"
        smallint sort_order
        timestamptz created_at
        timestamptz updated_at
        timestamptz closed_at "閉鎖 NULLなら活動中"
    }

    memberships {
        bigint id PK
        bigint user_id FK
        bigint department_id FK "CLUB_MEMBERと事務局はNULL"
        varchar role "CLUB_MEMBER/OFFICE/COACH/GUARDIAN/STUDENT"
        timestamptz created_at
    }

    guardian_students {
        bigint guardian_id PK,FK "保護者"
        bigint student_id PK,FK "生徒"
        timestamptz created_at
    }

    invitations {
        bigint id PK
        varchar email "招待先"
        bigint department_id FK "部門なし・事務局の招待はNULL"
        varchar role
        char token_hash UK "SHA-256"
        bigint guardian_id FK "結び付ける保護者 NULL可"
        bigint invited_by FK "最初の事務局はNULL"
        timestamptz sent_at "メールを送れた日時 NULL可"
        timestamptz expires_at
        timestamptz accepted_at "NULL可"
        timestamptz revoked_at "NULL可"
        timestamptz created_at
    }

    role_change_logs {
        bigint id PK
        bigint actor_id FK "操作した人 最初の事務局はNULL"
        bigint target_user_id FK "対象の人（親子では子）"
        varchar action "GRANT/REVOKE/LINK/UNLINK/PASSWORD_RESET/RENAME"
        bigint department_id "NULL可"
        varchar role "GRANT・REVOKEのときだけ"
        bigint related_user_id FK "親子の保護者 LINK・UNLINKのときだけ"
        varchar name_before "直す前の名前 RENAMEのときだけ"
        varchar name_after "直したあとの名前 RENAMEのときだけ"
        timestamptz created_at
    }

    accounts {
        bigint id PK
        bigint user_id FK
        varchar provider_id "常にcredential"
        varchar account_id "user_idと同じ値"
        varchar password "ハッシュ（scrypt）"
        timestamptz created_at
        timestamptz updated_at
    }

    sessions {
        bigint id PK
        bigint user_id FK
        varchar token UK
        varchar ip_address "NULL可"
        varchar user_agent "NULL可"
        timestamptz expires_at
        timestamptz created_at
        timestamptz updated_at
    }

    verifications {
        bigint id PK
        varchar identifier "再設定のリンク（ハッシュ）"
        varchar value "user_id"
        timestamptz expires_at
        timestamptz created_at
        timestamptz updated_at
    }

    rate_limits {
        char key_hash PK "数える単位のハッシュ"
        integer count
        timestamptz window_started_at
        timestamptz expires_at
    }
```

### 1.2 予定・出欠

```mermaid
erDiagram
    departments ||--o{ events : "予定を持つ"
    users ||--o{ events : "登録する"
    places ||--o{ events : "通常時の場所"
    places |o--o{ events : "雨天時の場所"
    events ||--o{ attendances : "出欠を持つ"
    users ||--o{ attendances : "出欠の対象の人"
    places ||--o{ place_images : "写真（最大4枚）"
    places ||--o{ place_statuses : "状況"
    place_statuses ||--o{ place_status_images : "写真（最大4枚）"
    place_statuses ||--o{ place_status_logs : "履歴"
    users ||--o{ place_statuses : "入れる・解決する"
    places ||--o{ place_notes : "情報共有の書き込み"
    place_notes ||--o{ place_note_images : "写真（最大4枚）"
    users ||--o{ place_notes : "書き込む"

    events {
        bigint id PK
        bigint department_id FK "クラブ全体の予定はNULL"
        varchar title
        timestamptz starts_at
        timestamptz ends_at
        bigint place_normal_id FK "通常時の場所（施設）"
        bigint place_rain_id FK "雨天時の場所（施設） NULL可"
        varchar place_mode "NORMAL/RAIN"
        timestamptz place_switched_at "NULL可"
        boolean attendance_required "出欠を取るか"
        timestamptz attendance_deadline "NULL可"
        timestamptz attendance_opened_at "回答の受付の時刻 NULL可"
        timestamptz reminder_sent_at "催促を送った日時 NULL可"
        bigint created_by FK
        uuid request_id "二重の送信を防ぐ まとめて登録した予定は同じ値"
        timestamptz created_at
        timestamptz updated_at
        timestamptz canceled_at "中止 NULL可"
    }

    places {
        bigint id PK
        varchar name UK "正式名称"
        varchar alias "よく使われる呼び名 NULL可"
        varchar address "住所"
        varchar note "行き方・駐車場など NULL可"
        timestamptz created_at
        timestamptz updated_at
        timestamptz retired_at "使用停止 NULLなら使用中"
    }

    place_images {
        bigint id PK
        bigint place_id FK
        smallint sort_order "0から。足すたびに最大+1"
        varchar storage_key "元の写真の保存先のキー"
        varchar thumbnail_key "一覧用の小さい版 NULL可"
        varchar content_type
        integer width "元の写真の横 px"
        integer height "元の写真の縦 px"
        timestamptz created_at
        timestamptz deleted_at "消した写真 NULLなら残っている"
    }

    place_statuses {
        bigint id PK
        bigint place_id FK
        varchar stage "UNAVAILABLE/CAUTION"
        text body "内容"
        date starts_on "いつから NULL可"
        date ends_on "いつまで NULL可"
        bigint created_by FK
        uuid request_id "二重の送信を防ぐ"
        timestamptz created_at
        timestamptz updated_at
        timestamptz resolved_at "解決 NULLなら未解決"
        bigint resolved_by FK "NULL可"
    }

    place_status_images {
        bigint id PK
        bigint status_id FK
        smallint sort_order
        varchar storage_key
        varchar thumbnail_key "NULL可"
        varchar content_type
        integer width
        integer height
        timestamptz created_at
        timestamptz deleted_at "NULL可"
    }

    place_status_logs {
        bigint id PK
        bigint status_id FK
        varchar action "CREATE/UPDATE/RESOLVE/REOPEN"
        varchar stage "操作のあとの値"
        text body
        date starts_on "NULL可"
        date ends_on "NULL可"
        bigint actor_id FK
        timestamptz created_at
    }

    place_notes {
        bigint id PK
        bigint place_id FK
        bigint created_by FK
        text body "写真があれば空でもよい"
        timestamptz created_at
        timestamptz edited_at "NULL可"
        timestamptz deleted_at "NULL可"
        bigint deleted_by FK "NULL可"
    }

    place_note_images {
        bigint id PK
        bigint note_id FK
        smallint sort_order
        varchar storage_key
        varchar thumbnail_key "NULL可"
        varchar content_type
        integer width
        integer height
        timestamptz created_at
        timestamptz deleted_at "NULL可"
    }

    attendances {
        bigint id PK
        bigint event_id FK
        bigint user_id FK "だれの出欠か（部門の予定は生徒、全体の予定は会員）"
        varchar status "PRESENT/ABSENT 未回答に戻したらNULL"
        varchar memo "事情のメモ NULL可"
        bigint answered_by FK "答えた人（保護者か本人） NULL可"
        timestamptz answered_at "NULL可"
        varchar previous_status "未回答に戻す前の出欠 NULL可"
        timestamptz reset_at "未回答に戻した日時 NULL可"
    }
```

### 1.3 連絡・質問・通知

```mermaid
erDiagram
    users ||--o{ announcements : "送る"
    departments ||--o{ announcements : "宛先の部門"
    announcements ||--o{ announcement_recipients : "宛先"
    users ||--o{ announcement_recipients : "受け取る"
    events ||--o{ announcements : "予定の変更の連絡"
    departments ||--o{ questions : "質問先"
    users ||--o{ questions : "質問する"
    questions ||--o{ question_posts : "やり取りの書き込み"
    users ||--o{ question_posts : "書き込む"
    question_posts ||--o{ question_post_mentions : "メンション"
    users ||--o{ question_post_mentions : "メンションされる"
    departments ||--o{ faqs : "Q&Aを持つ"
    questions |o--o{ faqs : "もとの質問"
    users ||--o{ notifications : "通知を受け取る"
    notifications ||--o{ notification_deliveries : "送る先"
    push_subscriptions |o--o{ notification_deliveries : "Web Pushの端末"
    users ||--o{ push_subscriptions : "Web Pushの登録"
    users ||--o{ notification_settings : "通知の設定"
    announcements ||--o{ announcement_images : "写真（最大4枚）"
    question_posts ||--o{ question_images : "写真（書き込みごとに最大4枚）"

    announcements {
        bigint id PK
        bigint department_id FK "全体連絡はNULL"
        bigint sender_id FK
        bigint event_id FK "予定の変更・雨天切り替えのとき NULL可"
        varchar event_action "UPDATE/CANCEL/UNCANCEL/RAIN/NORMAL/PARTICIPANTS NULL可"
        varchar title
        text body
        boolean is_urgent "緊急連絡"
        uuid request_id "二重の送信を防ぐ NULL可"
        timestamptz created_at
        timestamptz updated_at
        timestamptz edited_at "直したとき NULL可"
        integer renotify_count "再通知の回数"
        timestamptz last_renotified_at "NULL可"
    }

    announcement_images {
        bigint id PK
        bigint announcement_id FK
        smallint sort_order "0から。足すたびに最大+1"
        varchar storage_key
        varchar thumbnail_key "NULL可"
        varchar content_type
        integer width
        integer height
        timestamptz created_at
        timestamptz deleted_at "NULL可"
    }

    question_images {
        bigint id PK
        bigint post_id FK
        smallint sort_order "0から"
        varchar storage_key
        varchar thumbnail_key "NULL可"
        varchar content_type
        integer width
        integer height
        timestamptz created_at
        timestamptz deleted_at "NULL可"
    }

    announcement_recipients {
        bigint announcement_id PK,FK
        bigint user_id PK,FK
        timestamptz read_at "未読はNULL"
    }

    questions {
        bigint id PK
        bigint department_id FK "事務局への問い合わせはNULL"
        bigint asked_by FK "質問・問い合わせをした人"
        varchar status "OPEN/RESOLVED/WITHDRAWN"
        varchar last_post_side "ASKER/ANSWERER"
        timestamptz last_posted_at
        timestamptz first_answered_at "NULL可"
        bigint resolved_by FK "NULL可"
        timestamptz resolved_at "NULL可"
        timestamptz withdrawn_at "NULL可"
        uuid request_id
        timestamptz created_at
        timestamptz updated_at
    }

    question_posts {
        bigint id PK
        bigint question_id FK
        bigint author_id FK
        varchar side "ASKER/ANSWERER"
        text body "写真があれば空でもよい"
        uuid request_id
        timestamptz created_at
        timestamptz updated_at
        timestamptz edited_at "NULL可"
    }

    question_post_mentions {
        bigint post_id PK,FK
        bigint user_id PK,FK
    }

    faqs {
        bigint id PK
        bigint department_id FK "全体のQ&AはNULL"
        bigint source_question_id FK "NULL可"
        varchar question "名前を除いて書き直した質問"
        text answer
        boolean published
        smallint sort_order
        bigint created_by FK
        timestamptz created_at
        timestamptz updated_at
    }

    notifications {
        bigint id PK
        bigint user_id FK
        varchar type "ANNOUNCEMENT/EVENT/REMINDER/QUESTION/ANSWER/MESSAGE/REPORT/FACILITY/ACCOUNT"
        varchar source_key "操作の印（1人1通）"
        varchar title
        text body
        varchar link "開く画面（/events/12）"
        boolean is_urgent "緊急連絡"
        timestamptz created_at
        timestamptz read_at "ベルの既読 NULL可"
    }

    notification_deliveries {
        bigint id PK
        bigint notification_id FK
        varchar channel "EMAIL/PUSH"
        bigint push_subscription_id FK "PUSHのとき NULL可"
        varchar status "PENDING/SENT/FAILED/SKIPPED"
        smallint attempts "送った回数"
        timestamptz next_attempt_at
        timestamptz last_attempt_at "最後に送った日時（失敗も含む） NULL可"
        timestamptz sent_at "送れた日時 NULL可"
        varchar failure_reason "TEMPORARY/INVALID_ADDRESS/REJECTED NULL可"
        timestamptz resolved_at "事務局が対応済み NULL可"
        timestamptz created_at
    }

    push_subscriptions {
        bigint id PK
        bigint user_id FK
        text endpoint UK
        varchar p256dh
        varchar auth
        timestamptz created_at
    }

    notification_settings {
        bigint user_id PK,FK
        varchar type PK
        boolean email_enabled
        boolean push_enabled
        varchar message_mode "MESSAGEだけ ALL/UNTIL_OPEN/OFF NULL可"
    }
```

### 1.4 メッセージ・通報

```mermaid
erDiagram
    conversations ||--o{ conversation_members : "メンバー"
    users ||--o{ conversation_members : "参加する"
    conversations ||--o{ messages : "メッセージ"
    users ||--o{ messages : "送る"
    users ||--o{ favorites : "お気に入りに入れる"
    users ||--o{ favorites : "お気に入りに入る"
    messages ||--o{ reports : "通報される"
    users ||--o{ reports : "通報する"
    reports ||--o{ report_actions : "対応の記録"
    messages ||--o{ message_images : "写真（最大4枚）"

    conversations {
        bigint id PK
        varchar type "GROUP/DIRECT"
        varchar name "グループ名 DIRECTはNULL"
        varchar direct_key UK "DIRECTのみ 小さいID_大きいID"
        bigint created_by FK
        uuid request_id "グループの二重作成を防ぐ NULL可"
        timestamptz created_at
        timestamptz updated_at
        timestamptz last_message_at "トーク一覧の並び順"
        timestamptz deleted_at "グループの削除 NULL可"
        bigint deleted_by FK "NULL可"
    }

    conversation_members {
        bigint conversation_id PK,FK
        bigint user_id PK,FK
        bigint last_read_message_id "既読の位置 NULL可"
        timestamptz joined_at
        bigint joined_after_message_id "入った時点の最後のメッセージ NULL可"
        timestamptz left_at "外れたらNULL以外"
        varchar notify_mode "ALL/UNTIL_OPEN/OFF NULLは全体の値"
    }

    messages {
        bigint id PK
        bigint conversation_id FK
        bigint sender_id FK "お知らせは操作した人"
        varchar kind "USER/GROUP_CREATED/MEMBER_ADDED/MEMBER_REMOVED/GROUP_RENAMED"
        text body "写真があれば空でもよい"
        uuid request_id "二重送信を防ぐ NULL可"
        timestamptz created_at
        timestamptz updated_at "取り消し・非表示で進める"
        timestamptz retracted_at "送った人が取り消した NULL可"
        timestamptz hidden_at "通報対応で非表示 NULL可"
        bigint hidden_by FK "NULL可"
    }

    message_images {
        bigint id PK
        bigint message_id FK
        smallint sort_order "0から。足すたびに最大+1"
        varchar storage_key
        varchar thumbnail_key "NULL可"
        varchar content_type
        integer width
        integer height
        timestamptz created_at
        timestamptz deleted_at "NULL可"
    }

    favorites {
        bigint user_id PK,FK "登録した人"
        bigint favorite_user_id PK,FK "登録された人"
        timestamptz created_at
    }

    reports {
        bigint id PK
        bigint message_id FK
        bigint reporter_id FK
        varchar reason "HARASSMENT/PRIVACY/OTHER"
        varchar comment "ひとこと NULL可"
        varchar status "OPEN/IN_PROGRESS/RESOLVED"
        bigint context_from_message_id "前後の範囲の前の端 NULL可"
        timestamptz created_at
        timestamptz updated_at "状態を変えたときだけ"
    }

    report_actions {
        bigint id PK
        bigint report_id FK
        bigint actor_id FK "対応した事務局"
        varchar action "STATUS_CHANGE/HIDE_MESSAGE/UNHIDE_MESSAGE/REMOVE_MEMBER/NOTE"
        varchar to_status "STATUS_CHANGEだけ NULL可"
        bigint message_id FK "HIDE・UNHIDEだけ NULL可"
        varchar note "NOTEだけ NULL可"
        timestamptz created_at
    }
```

## 2. 設計のポイント

### 2.1 ロールは「所属」（memberships）1 つのテーブルで持つ
- ユーザーに直接ロールを持たせず、**ユーザー × 範囲（クラブ全体または部門） × ロール**の行で持つ。1 人が「サッカー部門の指導者」と「陸上部門の保護者」を兼ねられる。
- 事務局は `department_id` を NULL、`role = 'OFFICE'` の行で表す。部門のロールと同じ仕組みで付け外しでき、権限変更の記録（`role_change_logs`）も 1 つにまとまる。
- **クラブ会員**も `department_id` を NULL、`role = 'CLUB_MEMBER'` の行で表す。**利用者は全員この行を 1 つ持つ**（部門の人も、部門なしの人も）。部門の所属は、その上に足す行になる。
  - 例：佐藤さん（部門なし）＝ CLUB_MEMBER の 1 行。山田さん（サッカーの指導者）＝ CLUB_MEMBER ＋ サッカー × COACH の 2 行。
  - 「クラブ全体の情報を見られる人」は「CLUB_MEMBER の行を持つ人」と 1 つの条件で書ける。部門が閉鎖しても CLUB_MEMBER の行は残るので、クラブ全体の情報は見続けられる。
  - CLUB_MEMBER の行を消す（クラブをやめる）ときは、同じトランザクションで部門の所属も消す。
- 決まりは DB の制約でも守る（3. 参照）。「事務局・クラブ会員のロールなら部門は NULL、それ以外なら部門が必須」をチェック制約にする。
- 子どもかどうかは、**`guardian_students` の子として結び付いているか、または `role = 'STUDENT'` の所属を持つか**で決める。保護者のいない生徒も、部門なしの子どもも、同じ「子どもの制限」（見ることと自分の出欠の回答だけ）をかけられる。
- 事務局が 0 人になる操作は、アプリで「外したあとに事務局が 1 人以上残るか」を確かめる。同時に 2 人の事務局がお互いを外すと 0 人になりうるので、**事務局の行をロックしてから**数える。

### 2.1.1 ログインまわりは Better Auth のテーブルに合わせる
- `users`・`accounts`・`sessions`・`verifications` は、Better Auth の user・account・session・verification にあたる。`users.login_id` は username プラグインの列に割り当てる。
- 名前は本名のフルネームを、姓・名に分けて持つ（[アカウントの機能定義書 5.1](features/account.md#51-入力の決まり)）。Better Auth は `name` の列を必須とするので、`name` には「姓 名」を入れ、表示とユーザー検索にも使う。`name_kana` も同じ。姓・名とずれないよう、チェック制約で守る。
- ほかの人の名前を出す画面のために、`users` から見せてよい列（名前・ふりがな）だけを出すビュー `user_directory` と、所属を出す `membership_directory` を作る。メールアドレス・電話番号・ログイン ID は、ふつうの処理用の DB のユーザーからは自分・自分の子・事務局の分しか読めない（[組織の機能定義書 9 章](features/organization.md#9-dbrlsで守る範囲)）。ビューはテーブルの数に入れない。
- 連絡先には、見てよい番号だけを出すビュー `contact_directory`（載せた事務局・閉鎖していない部門の指導者・部門の代表番号）を作る。番号は `phone_public` がオンのときだけ入れる。`departments.representative_phone` は、ふつうの処理用の DB のユーザーに列ごとの読み取りの権限を与えず、このビューから読む（[カレンダー・連絡先の機能定義書 9 章](features/calendar-contacts.md#9-dbrlsで守る範囲)）。
- パスワードのハッシュは `users` ではなく `accounts` に持つ。名前などを読む処理から、ハッシュを読めないようにできる。
- `rate_limits` は、回数の制限を「IP アドレス＋アカウント」で数えるために自分で作る（Better Auth の標準では数えられない）。詳しくは [アカウントの機能定義書 5.6](features/account.md#56-回数の制限)。

### 2.2 部門で見られる範囲は、所属から判断する
- API は「ログイン中のユーザーが、その部門に所属しているか（または事務局か）」を `memberships` で確かめる。予定・連絡・質問・Q&A はすべて `department_id` を持つので、同じ判断で済む。
- `department_id` が NULL のもの（クラブ全体の予定・全体連絡・問い合わせ・全体の Q&A）は、「CLUB_MEMBER の行を持つか」で判断する。作る・変えるのは事務局だけ。
- 出欠は `guardian_students` で親子を確かめ、保護者は自分の子の分だけ答えられる。全体の予定では、保護者は自分の分も答える。

### 2.3 クラブ全体は「部門が NULL」で表す
- 全体の予定・全体連絡・問い合わせ・全体の Q&A は、部門のものと同じテーブルに入れ、`department_id` を NULL にして表す。画面・API・通知・既読の仕組みを部門のものと共通にできる。
- 別の案として「クラブ全体」という特別な部門を 1 行作る方法もある。しかしその方法だと、「全員が見られる」「事務局しか作れない」「閉鎖・削除できない」といった例外をその部門だけに書く必要があり、間違いのもとになる。NULL なら「部門ではない」ことが型の上ではっきりするため、こちらを選んだ。
- 部門の一覧を出すときは `department_id IS NULL OR department_id IN (所属している部門)` で、全体と部門をまとめて取り出す。
- 出欠の対象は、部門の予定なら「その部門の生徒」、全体の予定なら「クラブ会員全員」になる。そのため `attendances` は生徒に限らず `user_id` で持つ。

### 2.4 連絡の宛先は、送った時点で固定する（announcement_recipients）
- 既読・未読を「部門のメンバー − 読んだ人」で毎回計算すると、**送ったあとに部門に入った人が「未読」に入ってしまう**。
- そのため、送った時点のメンバーを `announcement_recipients` に書き、`read_at` で既読を持つ。未読の人の一覧は `read_at IS NULL` で取れる。
- 300 人規模なら、全体連絡でも 1 回に 300 行なので問題ない。
- 宛先と既読は数えるためのもので、だれが連絡を見られるかは、今の所属で決める（あとから部門に入った人も前の連絡を見られるが、宛先ではないので未読にならない）。子どもの既読・保護者の印・再通知の決まりは [連絡の機能定義書](features/announcement.md) に書いた。

### 2.5 グループと個別メッセージを 1 つの仕組みにする（conversations）
- グループも個別メッセージも「メンバーがいて、メッセージが並ぶ場所」なので、`conversations` の `type`（GROUP / DIRECT）で分ける。トーク一覧・既読・通報を 1 つの作りで扱える。
- 同じ 2 人の個別メッセージが 2 つできないように、`direct_key`（例：`12_34`、小さい ID を先にする）に一意制約を付ける。同時に「メッセージを送る」を押しても 1 つにまとまる。
- 既読はメッセージごとではなく、`conversation_members.last_read_message_id`（どこまで読んだか）で持つ。メッセージの数だけ行が増えるのを避けるため。
- グループに後から入った人は、入った後のメッセージだけを読める。比べるのは日時でなく、**入った時点の最後のメッセージの ID**（`joined_after_message_id`）にする。同じ時刻のメッセージの扱いが分かれないように。
- メッセージは直せない。送った人の取り消しは `retracted_at`、通報の対応の非表示は `hidden_at` で表し、行は消さない。「〇〇さんが入りました」などのお知らせも `messages` の行（`kind`）にして、トークの中に順に並べる。
- メッセージの通知の知らせ方（全部・開くまで 1 件・オフ）は、全体の値を `notification_settings.message_mode`、トークごとの値を `conversation_members.notify_mode` に持つ。「開くまで 1 件」は、通知の操作の印に既読の位置を入れて 1 件にまとめる（[メッセージの機能定義書 5.7](features/message.md#57-通知知らせ方)）。

### 2.6 通知は、いったん表に書いてから後ろで送る（notifications）
- 連絡を送る処理の中でメールを送ると、メールのサーバーが遅いと画面も待たされ、失敗すると連絡そのものが失敗する。
- そのため、連絡を保存するときに**同じトランザクションで**、通知（`notifications`。ベルの一覧の 1 行）と、送る先（`notification_deliveries`。メール 1 つと、Web Push の端末ごとに 1 つ）と、送る先ごとの pg-boss のジョブを作る。ワーカーが `PENDING` の送る先を送り、失敗したら `attempts` を増やして `next_attempt_at` を後ろにずらし、ジョブを積み直す。決めた回数失敗したら `FAILED` にして、事務局の画面（SCR-60）に出す。
- 役割の分け方：**`notification_deliveries` が送った結果の記録の正**で、pg-boss のジョブは「いつ送るか」を持つだけ（ジョブには送る先の ID だけを入れる）。ベルの一覧と送った結果を分けたのは、メール・Web Push を止めている人にもベルの一覧には出すため、また Web Push は端末の数だけ送るため。
- 1 回の操作で同じ人に 2 件作らないよう、`notifications` に操作の印（`source_key`）を持ち、`(user_id, source_key)` を一意にする（[通知の機能定義書 5.3](features/notification.md#53-1-人-1-通にまとめる)）。
- この形は「トランザクショナル・アウトボックス」と呼ばれる。連絡が保存されたのに通知が作られない、ということが起きない。

### 2.7 記録は消さない・書き換えない
- `role_change_logs` と `report_actions` は、追加だけを行い、更新・削除はしない。`role_change_logs` は、アプリの DB ユーザーに UPDATE・DELETE の権限を与えない（[組織の機能定義書 5.6](features/organization.md#56-権限変更の記録)）。`report_actions` も同じく、UPDATE・DELETE の権限を与えない（[通報の機能定義書 5.6](features/report.md#56-対応の記録)）。
- ユーザーは論理削除（`deleted_at`）、予定は中止（`canceled_at`）、部門は閉鎖（`closed_at`、2.9）にし、過去の記録から参照できるようにする。

### 2.8 通報の「前後 5 件」は、その場で取り出す
- 通報の時点でメッセージを写し取らず、`messages` から通報されたメッセージの前後 5 件を取り出して事務局に返す。メッセージは削除せず `hidden_at` で非表示にするだけなので、あとからでも同じ内容を確かめられる。
- 後ろの 5 件には、通報の後に届いたメッセージも入れる（5 件になるまで）。前の端は、通報した人がそのとき見られた範囲まで（`reports.context_from_message_id`。グループに後から入った人の通報で、入る前のやり取りを見せない）。お知らせは 5 件に数えない。
- 事務局に返すのはこの範囲だけにし、それ以外のメッセージを返す API は作らない。事務局に `messages` を読ませる RLS のポリシーは作らず、範囲を読む専用の DB の関数だけで返す（[通報の機能定義書 9 章](features/report.md#9-dbrlsで守る範囲)）。
- 範囲の中の取り消したメッセージは、**その通報の後に取り消したものだけ**中身を返す（通報より前に取り消したものは印だけ）。

### 2.9 部門は「閉鎖」で止め、削除は作り間違いのときだけにする
- 部門には `closed_at` を持たせる。NULL なら活動中、値があれば閉鎖。再開したら NULL に戻す。
- 閉鎖しても所属（`memberships`）は消さない。部門で見られる範囲を確かめるとき（2.2）に、**「所属している」かつ「部門が閉鎖していない」**を条件にする。こうすると、再開したときに所属を付け直す必要がない。
- 削除は、どのテーブルからも参照されていない部門だけを物理削除する。外部キーがあるので、参照されている部門は DB が削除を拒む（アプリの確認と DB の制約の二重で守る）。
- 閉鎖の処理（閉鎖の印・これからの予定の中止・連絡の作成・通知の作成）は 1 つのトランザクションで行う。途中で失敗したら全部取り消す。

### 2.10 活動場所は施設の一覧（places）を参照する
- 予定の場所を文字で持つと、似た名前の別の場所と取り違えるおそれがある。そのため、事務局が登録した施設（`places`）を `events.place_normal_id`・`place_rain_id` の外部キーで参照する。存在しない場所を DB が受け付けない。
- 施設の名前・住所を直すと、参照しているすべての予定に反映される。同じ施設の呼び方が予定ごとにばらつかない。
- 使わなくなった施設は `retired_at` で使用停止にする。外部キーで参照されている施設は DB が削除を拒むので、過去の予定の場所が消えることはない。
- 施設の数は多くても数十件なので、プルダウンの絞り込みは画面側で行う（使用中の施設を一度にすべて取り出す）。
- 将来、施設の空き状況との連携（SCH-06）をするときも、この `places` に情報を足せばよい。
- 施設の状況（SCH-08）は `place_statuses` に、1 つの施設に何件でも持つ（照明の故障と来月の改修が重なることがあるため）。施設の今の状況（使えない・一部使えない・使える）は列に持たず、解決していない状況と今日の日付から、そのつど決める。施設も状況も数十件ほどなので、数えても重くない。
- 期間は日本時間の日付（`date`）で持つ。「いつまで」は時刻ではなく日で決めるため。どちらも空なら「今から・解決するまで」。
- 状況はだれでも直せるので、だれが何をしたかを `place_status_logs` に追加だけで残す（`role_change_logs` と同じ考え方）。
- 施設の状況・情報共有の書き込み（`place_notes`）とその写真は、事務局・指導者だけが読める。`places`・`place_images` は予定の詳細で使うので、在籍中の人全員が読める。詳しい決まりは [施設の機能定義書](features/facility.md) に書いた。

### 2.10.1 予定の変更は連絡として残す
- 予定を変えて知らせる・中止する・中止を取り消す・雨天時の場所に切り替えるときは、`announcements` に連絡を 1 つ作り、`event_id` と `event_action` で予定と操作を結び付ける。連絡の一覧に残り、既読の仕組み（2.4）をそのまま使えるため。予定の登録は通知だけにし、連絡は作らない。
- 日付を複数選んでまとめて登録した予定は、1 つずつ別の行にする（あとから 1 つずつ変える・中止するため）。同じ保存で作った予定は同じ `request_id` を持ち、通知は 1 人 1 通にまとめる。
- 日をまたぐ予定（最長 14 日）も 1 つの行で、`starts_at`・`ends_at` の日付が違うだけ。詳しい決まりは [予定の機能定義書](features/schedule.md) に書いた。
- 予定に来ている人（出席・未回答の人と、その保護者）にだけ送る**参加者への連絡**も、`event_id` に予定、`event_action` に `PARTICIPANTS` を入れた連絡にする。宛先の決め方は [連絡の機能定義書 5.13](features/announcement.md#513-予定の参加者への連絡)。

### 2.11 写真は、付ける先ごとのテーブルに持つ（*_images）
- 写真は、トーク（`message_images`）・連絡（`announcement_images`）・質問と回答（`question_images`）・施設（`place_images`）の **4 つのテーブル**に分けて持つ。列は SNSーapp の `post_images` と同じ形（保存先のキー・一覧用の小さい版のキー・形式・表示順）にする。
- 別の案として、1 つの `images` テーブルに「付けた先の種類」と「付けた先の ID」を持たせる方法もある。しかしその方法だと**外部キーを張れず**、付けた先が消えたのに写真だけが残る、ということを DB が防げない。また、「この写真をだれが見られるか」を決めるのに、種類ごとに分岐する処理が必要になる。テーブルを分ければ、写真を見られる人は「付けた先を見られる人」と同じ判断（2.2）で済むため、こちらを選んだ。
- **写真を返すときは、付けた先を見る権限をサーバーで確かめる**。SNSーapp は画像を CloudFront からだれでも開ける URL で配ったが、このアプリでは子どもの写真やトークの中身を扱うため、そうしない。確かめたあとに、**短い時間（数分）だけ使える URL** を発行して返す。保存先（バケット）は公開しない。
- 保存先のキーには、ユーザーや部門の名前を入れず、推測できない値（UUID）を使う。例：`messages/{UUID}.jpg`、小さい版は `messages/{UUID}.thumb.jpg`。
- 通報（2.8）で事務局に返す 11 件のメッセージには、その写真も含める。メッセージを非表示（`hidden_at`）にすると、参加者には写真の URL も返さない。事務局は非表示を戻せる。トークの写真だけを消す操作はない（送った人も事務局も。`message_images.deleted_at` は今は使わない）。
- 質問の写真は、やり取りの書き込み（`question_posts`）ごとに付ける（`question_images.post_id`）。質問の本文も回答も書き込みなので、前の「質問か回答か」の列（`part`）は使わない。Q&A（`faqs`）には写真を写さないので、`faqs` には写真のテーブルを作らない。
- 写真は、付けた先と同じく消さずに残す。付けた先の行は論理削除や非表示で残るため、ON DELETE CASCADE は、作り間違いの施設の削除（2.10）のときだけ働く。
- 送った人は、あとから写真を足す・消すことができる（トークを除く）。消すときは行を消さず `deleted_at` を入れる（保存先のファイルも残す）。消した写真は、だれにも返さない。トークは、取り消しも行を残し、通報の後に取り消したものは事務局が確かめられる（2.8）。
- 消した写真を残すので、`sort_order` は 4 以上になることがある（足すたびに、消した写真を含めた最大の値に 1 を足す）。並び順に使うのは大小だけ。
- `width`・`height` は、向きを直したあとの元の写真の縦横。画面が、写真を読み込む前に場所を空けておくために返す。
- 写真の処理・保存・見られる範囲の詳しい決まりは、[写真の機能定義書](features/photo.md) に書いた。

## 3. 主な制約とインデックス

| テーブル | 制約・インデックス | 目的 |
|---------|------------------|------|
| users | `email` と `login_id` にそれぞれ一意制約（NULL は重複可）。チェック制約：`email` と `login_id` のどちらかは必須 | ログインの手段を必ず持たせる |
| users | チェック制約：`login_id ~ '^[a-z0-9]{4,20}$'`、`name = family_name \|\| ' ' \|\| given_name`、`name_kana = family_name_kana \|\| ' ' \|\| given_name_kana` | ログイン ID を半角の英数字だけにする・表示用の名前を姓・名とずらさない |
| accounts | 一意制約 `(provider_id, account_id)`、`(user_id)` | パスワードを 1 人に 1 つにする |
| sessions | インデックス `(user_id)` | その人のセッションをまとめて消す |
| verifications | インデックス `(identifier)` | 再設定のリンクを探す |
| rate_limits | インデックス `(expires_at)` | 期限を過ぎた行を消す |
| invitations | 部分一意インデックス `(email) WHERE accepted_at IS NULL AND revoked_at IS NULL` | 同じアドレスへの招待を 1 つだけにする |
| invitations | チェック制約：`email` は小文字だけ | 大文字・小文字だけが違う招待を 2 つ作らない |
| invitations | 一意制約 `(token_hash)` | リンクから招待を探す |
| invitations | チェック制約：ロールと部門の組み合わせ（memberships と同じ）。`guardian_id` があるのは `role IN ('STUDENT', 'CLUB_MEMBER')` のときだけ | 間違った組み合わせの招待を作らない |
| users | `name_kana`・`name` に pg_trgm の GIN インデックス（ユーザー検索を作るときに足す） | 入力中の候補表示（部分一致）を速くする |
| memberships | 一意制約 `(user_id, department_id, role)`。部門が NULL の行用に部分一意インデックス `(user_id, role) WHERE department_id IS NULL` | 同じ所属を二重に付けない（NULL は一意制約で重複を防げないため） |
| memberships | インデックス `(department_id, role)` | 部門の人をロールごとに取り出す |
| memberships | チェック制約：`role IN ('OFFICE', 'CLUB_MEMBER')` なら `department_id IS NULL`、それ以外なら `department_id IS NOT NULL` | 事務局・クラブ会員と部門のロールの取り違えを防ぐ |
| club_settings | チェック制約 `id = 1` | クラブの設定を 1 行だけにする |
| guardian_students | チェック制約 `guardian_id <> student_id`。インデックス `(student_id)` | 自分を自分の子にしない・子のほうから保護者を探す |
| role_change_logs | チェック制約：`GRANT`・`REVOKE` なら `role` が必須で `related_user_id` は NULL、`LINK`・`UNLINK` なら `related_user_id` が必須で `role` は NULL、`PASSWORD_RESET`・`RENAME` ならどちらも NULL。`name_before`・`name_after` は、`RENAME` なら必須で、ほかは NULL。インデックス `(target_user_id, id)` | 記録の形をそろえる・人で絞り込む |
| events | インデックス `(department_id, starts_at)`。全体の予定用に部分インデックス `(starts_at) WHERE department_id IS NULL` | カレンダーの表示（全体と部門を重ねて取る） |
| events | チェック制約 `ends_at > starts_at`、`ends_at <= starts_at + interval '14 days'`、`place_mode IN ('NORMAL', 'RAIN')`、`place_mode = 'RAIN'` なら `place_rain_id IS NOT NULL`、`place_rain_id <> place_normal_id`、`attendance_required` なら `attendance_deadline IS NOT NULL`、`attendance_deadline <= starts_at` | 雨天時の場所がないのに切り替えない・同じ施設を雨天時に選ばない・日をまたぐ予定を 14 日までにする・回答期限を始まりより前にする |
| events | 一意制約 `(created_by, request_id, starts_at)` | 二重の送信を防ぐ。まとめて登録した予定は同じ `request_id` を持つので、`starts_at` まで含めて一意にする（[予定の機能定義書 8 章](features/schedule.md#8-データ)） |
| announcements | チェック制約：`event_action` は `event_id` があるときだけ入れる（`event_id` があれば必ず入れる）、`event_id` があり `event_action` が `PARTICIPANTS` でなければ `is_urgent` はオフ、`renotify_count >= 0`、`last_renotified_at` は `renotify_count > 0` のときだけ | 予定の変更の連絡の種類を、予定と結び付けて持つ・再通知の記録の形を守る |
| announcements | 一意制約 `(sender_id, request_id)`（NULL は重複可）。インデックス `(department_id, id)`、全体連絡用の部分インデックス `(id) WHERE department_id IS NULL` | 二重の送信を防ぐ・新しい順の一覧（[連絡の機能定義書 8 章](features/announcement.md#8-データ)） |
| places | `name` に一意制約。インデックス `(retired_at)` | 同じ正式名称を二重に登録しない・使用中の施設を取り出す |
| attendances | 一意制約 `(event_id, user_id)` | 1 人 1 つの回答（上書き） |
| attendances | チェック制約：`status`・`previous_status` は `PRESENT`・`ABSENT` か NULL、`status` が NULL なら `answered_by`・`answered_at`・`memo` も NULL、`status` があれば `answered_by`・`answered_at` もある。インデックス `(user_id, event_id)` | 回答の形を守る・ホームの自分の回答（[出欠の機能定義書 8 章](features/attendance.md#8-データ)） |
| events | チェック制約：`attendance_required` なら `attendance_opened_at IS NOT NULL`。部分インデックス `(attendance_deadline) WHERE attendance_required AND reminder_sent_at IS NULL AND canceled_at IS NULL` | 催促する予定を探す |
| announcement_recipients | インデックス `(user_id, read_at)` | 自分宛て・未読の連絡の一覧 |
| notifications | 一意制約 `(user_id, source_key)`。インデックス `(user_id, id)`、部分インデックス `(user_id) WHERE read_at IS NULL`、`(created_at)` | 1 人 1 通・ベルの一覧・未読の数・90 日を過ぎた行を消す（[通知の機能定義書 8 章](features/notification.md#8-データ)） |
| notification_deliveries | インデックス `(status, next_attempt_at)`。部分インデックス `(id) WHERE status = 'FAILED' AND resolved_at IS NULL`。外部キー `notification_id` は ON DELETE CASCADE、`push_subscription_id` は ON DELETE SET NULL | 送るものを取り出す・送れなかった通知の一覧 |
| conversations | `direct_key` に一意制約（NULL は重複可）。一意制約 `(created_by, request_id)`。チェック制約：`GROUP` なら `name` があり `direct_key` が NULL、`DIRECT` なら逆で `deleted_at` は NULL | 同じ 2 人の個別メッセージを 1 つにする・グループの二重作成を防ぐ（[メッセージの機能定義書 8 章](features/message.md#8-データ)） |
| conversation_members | インデックス `(user_id, left_at)`。チェック制約 `notify_mode IN ('ALL', 'UNTIL_OPEN', 'OFF')` | 自分のトーク一覧・知らせ方の値を限る |
| messages | インデックス `(conversation_id, id)`・`(conversation_id, updated_at)`。一意制約 `(sender_id, request_id)`。チェック制約：`kind` は 5 つの値、`USER` でないものは `retracted_at`・`hidden_at` が NULL、`hidden_at` と `hidden_by` は両方 NULL か両方あり | メッセージを順に読む・前後 5 件を取る・未読の数・取り消しと非表示を確かめる・二重の送信を防ぐ |
| favorites | チェック制約 `user_id <> favorite_user_id` | 自分をお気に入りにしない |
| reports | 一意制約 `(message_id, reporter_id)`。インデックス `(status, created_at)` | 同じ人が同じメッセージを 2 回通報しない・未対応の通報の一覧（[通報の機能定義書 8 章](features/report.md#8-データ)） |
| report_actions | インデックス `(report_id, created_at)`。チェック制約：`action` ごとに `to_status`・`message_id`・`note` のどれを入れるか | 対応の記録を古い順に出す・記録の形を守る |
| message_images・announcement_images・place_images | 一意制約 `(付けた先の ID, sort_order)`。チェック制約 `sort_order >= 0`、`width > 0`、`height > 0`。外部キーは ON DELETE CASCADE | 同じ順番を二重に使わない。付けた先と一緒に消える。4 枚までは、消した写真を数えないので、アプリで付けた先の行をロックしてから数える（[写真の機能定義書 5.4](features/photo.md#54-写真を足す消す)） |
| place_status_images・place_note_images | 上の写真のテーブルと同じ（一意制約 `(付けた先の ID, sort_order)`、チェック制約、ON DELETE CASCADE） | 写真の共通の形（[写真の機能定義書 8 章](features/photo.md#8-データ)） |
| place_statuses | チェック制約 `stage IN ('UNAVAILABLE', 'CAUTION')`、`starts_on <= ends_on`（両方あるとき）、`resolved_at` と `resolved_by` は両方 NULL か両方あり。一意制約 `(created_by, request_id)`。インデックス `(place_id, resolved_at)`。外部キーは ON DELETE CASCADE | 状況の形を守る・二重の送信を防ぐ・施設ごとの未解決の状況を取り出す |
| place_status_logs | チェック制約 `action IN ('CREATE', 'UPDATE', 'RESOLVE', 'REOPEN')`。インデックス `(status_id, created_at)`。外部キーは ON DELETE CASCADE | 履歴の種類を限る・状況ごとの履歴を読む |
| place_notes | インデックス `(place_id, created_at, id)`。外部キーは ON DELETE CASCADE | 施設ごとの書き込みを新しい順に読む |
| question_images | 一意制約 `(post_id, sort_order)`。チェック制約 `sort_order >= 0`、`width > 0`、`height > 0`。外部キーは ON DELETE CASCADE | 書き込みごとの順番。4 枚までは上と同じくアプリで確かめる |
| questions | 一意制約 `(asked_by, request_id)`。チェック制約：`status`・`last_post_side` の値、解決・取り下げの列は状態に合うときだけ。インデックス `(department_id, status, last_post_side, last_posted_at)`・`(asked_by, last_posted_at)` | 二重の送信を防ぐ・受付の一覧と未回答の数（[質問・Q&A の機能定義書 8 章](features/qa.md#8-データ)） |
| question_posts | 一意制約 `(author_id, request_id)`。チェック制約 `side IN ('ASKER', 'ANSWERER')`。インデックス `(question_id, id)` | 二重の送信を防ぐ・やり取りを古い順に読む |
| messages・question_posts | チェック制約は付けない（本文が空かどうかと写真の枚数は、別のテーブルにまたがるため） | 「本文か写真のどちらかは必須」はアプリで確かめる |

## 4. テーブル一覧

| 領域 | テーブル | 内容 | 主な機能 |
|------|---------|------|---------|
| ユーザー・権限 | club_settings | クラブの設定（名前・代表番号） | ADM-09 |
| | users | 利用者 | ACC |
| | departments | 部門 | ADM-02, ADM-08 |
| | memberships | 所属（ユーザー × 範囲 × ロール） | ADM-04 |
| | guardian_students | 保護者と生徒の親子 | ACC-02, ATT-01 |
| | invitations | 招待 | ADM-03, ACC-01 |
| | role_change_logs | 権限変更の記録（所属の付け外し・親子の結び付け・事務局によるパスワードの設定し直し・名前の直し） | ADM-05 |
| | accounts | パスワード | ACC-01〜04 |
| | sessions | ログイン中の端末 | ACC-03 |
| | verifications | パスワードの再設定のリンク | ACC-04 |
| | rate_limits | 回数の制限 | ACC-01, ACC-03, ACC-04 |
| 予定・出欠 | events | 予定 | SCH |
| | places | 施設（活動場所） | ADM-10, SCH-01 |
| | place_images | 施設の写真 | ADM-10, SCH-01 |
| | place_statuses | 施設の状況（使えない・一部使えない） | SCH-08 |
| | place_status_images | 施設の状況の写真 | SCH-08 |
| | place_status_logs | 施設の状況の履歴 | SCH-08 |
| | place_notes | 施設の情報共有の書き込み | SCH-09 |
| | place_note_images | 書き込みの写真 | SCH-09 |
| | attendances | 出欠（部門の予定・全体の予定） | ATT |
| 連絡・質問・通知 | announcements | 連絡 | NTC-01 |
| | announcement_images | 連絡の写真 | NTC-08 |
| | announcement_recipients | 連絡の宛先と既読 | NTC-02, NTC-03 |
| | questions | 質問・問い合わせ（状態） | QA-01, QA-02, QA-05 |
| | question_posts | 質問のやり取りの書き込み（質問の本文・続き・回答） | QA-01, QA-02, QA-05 |
| | question_post_mentions | 書き込みのメンション | QA-01, QA-05 |
| | question_images | 書き込みの写真 | QA-07 |
| | faqs | Q&A | QA-03 |
| | notifications | 通知（ベルの一覧） | NTC-04 |
| | notification_deliveries | 通知の送る先（メール・Web Push の端末ごと。アウトボックス） | NTC-04 |
| | push_subscriptions | Web Push の登録 | NTC-04 |
| | notification_settings | 通知の設定 | NTC-05 |
| メッセージ・通報 | conversations | グループ・個別メッセージ | MSG-01〜03 |
| | conversation_members | 参加者と既読の位置 | MSG-01〜03 |
| | messages | メッセージ | MSG-01, MSG-02 |
| | message_images | メッセージの写真 | MSG-07, ADM-06 |
| | favorites | お気に入り | MSG-05 |
| | reports | 通報 | MSG-06, ADM-06 |
| | report_actions | 通報への対応の記録 | ADM-06 |

合計 38 テーブル。各テーブルの列の詳しい定義（型・NULL・既定値）は、テーブルを作る PR で 4.1 に追記する。

### 4.1 列の定義

テーブルを作ったら、ここに足す。**正は `server/db/schema/` のコードと `drizzle/` のマイグレーション**。

**共通の決まり**
- `id` は `bigint` の連番（`GENERATED BY DEFAULT AS IDENTITY`）。ほかのテーブルを指す列も `bigint`。
- 日時は `timestamptz(3)`（ミリ秒まで）。PostgreSQL の既定はマイクロ秒までだが、JavaScript の日時はミリ秒までなので、そのままだと、画面から戻った `updatedAt` と比べたとき（[API の共通の決まり 7.1](06_api_conventions.md#71-同時に変更したとき)）に、だれも変えていなくても違う値になってしまう。
- `created_at`・`updated_at` は NOT NULL、既定値は `now()`。`updated_at` は、Drizzle で変えるたびに今の日時になる。
- 外部キーは、書いていなければ、参照されている行を消せない（ON DELETE NO ACTION）。

下の表では、上の共通の列を省く。

| テーブル | 列 | 型 | NULL | 既定値 |
|---------|----|----|:---:|-------|
| club_settings | id | smallint | − | 1 |
| | name | varchar(30) | − | |
| | representative_phone | varchar(11) | ○ | |
| users | email | varchar(254) | ○ | |
| | email_verified | boolean | − | false |
| | login_id | varchar(20) | ○ | |
| | family_name・given_name | varchar(20) | − | |
| | family_name_kana・given_name_kana | varchar(20) | − | |
| | name・name_kana | varchar(41)（姓 20 ＋ 空白 ＋ 名 20） | − | |
| | phone | varchar(11)（ハイフンなし） | ○ | |
| | phone_public | boolean | − | false |
| | deleted_at | timestamptz(3) | ○ | |
| departments | name | varchar(30) | − | |
| | representative_phone | varchar(11) | ○ | |
| | sort_order | smallint | − | |
| | closed_at | timestamptz(3) | ○ | |
| memberships | user_id | bigint | − | |
| | department_id | bigint | ○ | |
| | role | varchar(20) | − | |
| guardian_students | guardian_id・student_id | bigint（2 つで主キー） | − | |
| accounts | user_id | bigint | − | |
| | provider_id・account_id | varchar(20) | − | |
| | password | varchar(255) | − | |
| sessions | user_id | bigint | − | |
| | token | varchar(64) | − | |
| | ip_address | varchar(45)（IPv6 の長さ） | ○ | |
| | user_agent | varchar(255)（長いものは切る） | ○ | |
| | expires_at | timestamptz(3) | − | |
| rate_limits | key_hash | char(64)（主キー） | − | |
| | count | integer | − | |
| | window_started_at・expires_at | timestamptz(3) | − | |

## 5. 今後決めること

| 内容 | 案 |
|------|-----|
| 出欠の回答の履歴を残すか | 初回は最後の回答とだれが答えたか、日時が変わって未回答に戻す前の出欠（`previous_status`）だけを持つ。行き違いの調査が必要になったら履歴のテーブルを足す（[出欠の機能定義書 13 章](features/attendance.md#13-ほかの機能定義書で決めること将来の拡張)） |
