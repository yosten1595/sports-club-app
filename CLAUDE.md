# sports-club-app – Claude Code 作業ルール

以下は厳守するルール。例外は認めない。迷ったら作業を止めてユーザーに確認する。
（SNSーapp のルールを、このプロジェクトの技術構成（Nuxt・pnpm）に合わせて引き継いでいる）

## 0. 設計ドキュメント
- 仕様は `docs/` が正。実装の前に、要件定義書（`docs/01_requirements.md`）と、該当する機能定義書（`docs/features/*.md`。作ったら）を読む。
- 技術の選び方・版・設計の決まりは `docs/05_tech_stack.md`（技術構成書）に従う。ほかの技術を足すときは、先に技術構成書を直す。
- 仕様を変える場合は、コードより先に（または同じ PR で）ドキュメントを更新する。
- **見られる範囲（権限）は、サーバーの処理と DB（RLS）の 2 か所で守る**（技術構成書 5.1）。画面でボタンを隠すだけにしない。見る権限のないデータは 404 を返す。
- 写真は、付けた先を見てよい人にだけ、期限付きの URL で渡す（技術構成書 5.3）。保存先を公開しない。

## 1. Issue ファースト
- コード・ドキュメントの変更を伴う作業は、**必ず先に GitHub Issue を作る**（既存 Issue があればそれを使う）。
- Issue なしでブランチ作成・コミットをしない。
- Issue は `.github/ISSUE_TEMPLATE/` のテンプレートに沿って、目的・完了条件を書く。
- 作成は `gh issue create`。作成前に重複する Issue がないか `gh issue list` で確認する。

## 2. ブランチ
- `main` では作業しない。`main` への直接コミット・直接 push は禁止。
- 命名規則: `<type>/<issue番号>-<kebab-case の短い説明>`
  - type: `feature` / `fix` / `docs` / `refactor` / `chore` / `test` / `ci`
  - 例: `feature/12-photo-upload`、`ci/20-add-ci-workflow`
  - 正規表現: `^(feature|fix|docs|refactor|chore|test|ci)/[0-9]+-[a-z0-9]+(-[a-z0-9]+)*$`
- 1 Issue = 1 ブランチ = 1 PR。ブランチは最新の `main` から切る。前の PR の内容が必要なときだけ、その PR のブランチから切り、PR 本文に「#n の上に作っている」と書く。

## 3. コミット
- メッセージは英語の命令形で簡潔に。末尾に関連 Issue を `(#12)` の形で付ける。
- 例: `Add photo upload API (#12)`
- 1 コミット 1 論理変更。無関係な変更を混ぜない。

## 4. Push と Pull Request
- push は作業ブランチのみ。`--force` / `--force-with-lease` は使わない。
- 変更は必ず PR 経由で `main` に入れる。PR 本文には `Closes #<番号>` を入れ、`.github/pull_request_template.md` に沿って書く。
- PR の題名・本文は英語で書く。本文の最後の「読み方の解説」の章だけは日本語で、その PR で何をしているかと、よく出る書き方・決まりを具体例と一緒に説明する。Issue と `docs/` は日本語のまま。
- PR の作成まではやってよいが、**マージはユーザーが行う**（Claude はマージしない）。
- PR を作ったら CI の完了を待ち（`gh pr checks <番号> --watch`）、**すべて成功してからマージを依頼する**。失敗したら直してから依頼する（9 章）。
- ブランチ保護（`.github/BRANCH_PROTECTION.md`）を回避・解除する操作をしない。

## 5. 開発環境のポート
- 開発サーバーは**必ず既定のポート**で起動する。別のポートでの一時起動はしない。

  | もの | ポート |
  |------|-------|
  | Nuxt のアプリ（`pnpm dev`） | **3000** |
  | PostgreSQL（Docker Compose） | **5435**（TaskManagement の 5433・SNSーapp の 5434 とずらす） |
  | S3 互換のエミュレーター（Docker Compose） | **9092**（SNSーapp の 9090 とずらす） |
  | Mailpit（Docker Compose） | **8025**（画面）・**1025**（SMTP） |

  E2E テストで使うポートは、E2E テストを入れるときにこの表に足す。
- ポートが競合したら、**占有しているプロセスを停止してから**既定のポートで起動する。
  - 停止は `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/free-port.ps1 -Port 3000` を使う（PID 指定で停止。Docker 関連は対象外）。
  - `taskkill /IM node.exe` のようにプロセス名で一括停止しない（ほかのプロジェクトの Node.js まで止まる）。アプリのサーバー以外は止めない。
- `--port` / `-p`、`PORT` / `NUXT_PORT` / `NITRO_PORT` の環境変数でポートを変えない。
- 起動手順は `.claude/skills/dev-servers/SKILL.md`（スキル `dev-servers`）を参照。

## 6. 強制の仕組み
- `.claude/hooks/guard-git.ps1`（`.claude/settings.json` の PreToolUse フック）が、上記のうち機械的に判定できるものをブロックする:
  - main 上での `git commit` / `git push`、main・master を対象とする push
  - force push
  - 命名規則に違反するブランチの作成
  - Issue 番号を含まない `gh pr create`
  - `gh pr merge`（マージはユーザーが行う）
- `.claude/hooks/guard-ports.ps1` が、既定以外のポートを指定する開発サーバーの起動をブロックする。
- `.claude/hooks/guard-tests.ps1` が、アプリのコードを変えたのにテストのファイルが 1 つも変わっていない `gh pr create` をブロックする（8 章）。
- フックが拒否した場合は回避せず、ルールに沿ってやり直す（Issue を作る等）。
- GitHub 側の設定（ブランチ保護）は `.github/BRANCH_PROTECTION.md` を参照。

## 7. スキル
- `dev-servers`：開発環境（Docker Compose・Nuxt のアプリ・ワーカー）の起動・再起動
- `quality-check`：PR 前の品質チェック（Lint・型チェック・テスト・ビルド）と、テストの書き方
- `feature-done`：機能の完了までの手順（テストの計画と追加 → コードを壊して確かめる → 品質チェック → 変更した画面だけ動作確認 → PR に結果を書く）

## 8. 作業の分け方と完了の条件
- 作業は**機能定義書・機能 ID の単位で細かく分ける**。1 単位 = 1 Issue = 1 PR。
  - 似た小さな変更はまとめてよい。ただし、どの変更が原因か・どこまでできているかを追えなくなるほど大きくしない。
  - 設計書・画面・サーバー・CI のように種類が違う変更は、目安として分ける。
- 各単位は **計画 → 実装 → テスト → 品質チェック → 動作確認** の順に進め、前の段階が終わってから次へ進む。
- 機能を追加・変更したら、PR を作る前に次をすべてそろえる（手順はスキル `feature-done`）:
  1. テストを足す（壊れたら困る・壊れやすい・気づきにくいところを手厚く）
  2. `quality-check` を通す
  3. **変更した画面・API だけ**動作確認する
  4. PR の「How to verify」「Not verified」に、確認したこと・しなかったこと（理由付き）を書く
- テストを足さない場合は、先にユーザーの了承を取り、PR 本文と PR 作成コマンドの行に `テストなしの理由: <理由>` を書く。

### 自動テストの決まり
- テストを書いたら、確かめたい箇所のコードを**一時的に壊して**、テストが失敗することを確かめる。確かめたら必ず戻す。
- **権限表のテスト**：要件定義書 4.1 の権限表を変えたら、同じ PR で権限のテスト（ロール × 操作のすべての組み合わせ）も直す。API を足したら、その API を権限のテストに加える。
- テストは互いに独立させる。データはテストの中で作り、ほかのテストの結果に頼らない。開発用の DB は使わない（Testcontainers の使い捨ての PostgreSQL を使う）。
- 外部のサービス（メール・Web Push・写真の保存先）には、テストから本物の本番サービスへつながない。偽物か、開発用のコンテナ（Mailpit・S3 互換のエミュレーター）を使う。
- 時刻に関わる処理（催促・期限）は、テストの中で時刻を固定して確かめる。
- `.only`・`.skip` を付けたままコミットしない。たまに失敗するテストは、`skip` で隠さずに Issue を作って直す。
- テストの置き場所・書き方は `quality-check` スキルに従う。

## 9. CI（GitHub Actions）
- CI は `.github/workflows/` に置き、PR ごと・main への push ごとに動かす。PR では、少なくとも `quality-check` と同じこと（Lint・型チェック・テスト・ビルド）を行う。E2E テストは、入れたら主な流れを PR で動かす（技術構成書 8.1）。
- **CI がすべて成功してからマージする。** 失敗したら、その PR の中で直してから CI をもう一度通す。main で失敗したら、Issue を作って最優先で直す。
- CI を通すためだけに、チェックの無効化・警告の抑制・テストの削除や `skip` をしない。
- ワークフローの決まり:
  - 依存関係は `pnpm install --frozen-lockfile` で入れる（`pnpm-lock.yaml` と違う版を入れない）。
  - Node.js・pnpm の版は、技術構成書 11 章と `package.json`（`engines`・`packageManager`）に合わせる。
  - `permissions` は必要な分だけにする（既定は `contents: read`）。
  - 秘密の値はワークフローに直接書かない。必要なら GitHub の Secrets を使う。
  - ブランチ名や PR の題名など、外から入る値を `run:` に直接埋め込まない（環境変数で渡す）。
  - 失敗したときに調べられるよう、E2E テストの結果などは Artifact に残す。
- ワークフローを足す・変えるときも Issue・PR で行い、その PR の上で CI が実際に動いて成功することを確かめる。
- CI が落ちたときは、`gh pr checks <番号>`・`gh run view <run-id> --log-failed` で原因を見て、まず手元で同じコマンドを再現する。
