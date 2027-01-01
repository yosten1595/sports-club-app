---
name: quality-check
description: コードを変更したあと、またはPRを出す前に、品質チェック（ESLint・Prettier・型チェック・テスト・ビルド）を実行するときと、テストを書くときに使う。「品質チェックして」「lintして」「テストを書いて」「PRを出す前に確認して」「CIが落ちた」などで使用する。
---

# 品質チェック

PR 上の CI（`.github/workflows/`）も同じ内容を実行するので、**手元で通してから push する**（CLAUDE.md 9 章）。

## 実行するコマンド

```bash
pnpm lint        # ESLint（@nuxt/eslint）と Prettier。警告もエラー扱い。0 件であること
pnpm typecheck   # nuxt typecheck（vue-tsc）。.vue の中まで型を調べる
pnpm test        # Vitest。DB を使うテストは Testcontainers の PostgreSQL（Docker Desktop が必要）
pnpm build       # 本番ビルド
```

- 依存関係を入れるときは `pnpm install --frozen-lockfile`（CI と同じ）。版を変えるときだけ `pnpm add`・`pnpm update` を使い、技術構成書 11 章の表も直す。
- E2E テスト（Playwright）は、画面の操作の流れ・API のつながりを変えたときに実行する。手順は E2E テストを入れる Issue で、スキルにして足す。

> 4 つのコマンドは `package.json` の `scripts` にある。`pnpm format` で ESLint の自動修正と Prettier の整形をまとめて行える。
> Markdown（設計書・ルール・スキル）は手で整えた表があるので、Prettier の対象から外している（`.prettierignore`）。

## テストの置き場所

| テストするもの | 置き場所 | 動かし方 |
|---------------|---------|---------|
| 画面と共通の処理（`shared/`・`app/composables/` など） | 対象の隣に `<名前>.test.ts` | Vitest（Node.js） |
| 画面の部品・画面（`app/components/`・`app/pages/`） | 対象の隣に `<名前>.test.ts` | Vitest ＋ @nuxt/test-utils ＋ Vue Testing Library |
| サーバーの処理・API・権限・RLS（`server/`） | `tests/server/**/<名前>.test.ts` | Vitest ＋ Testcontainers の PostgreSQL |
| ワーカー（`worker/`） | `tests/worker/**/<名前>.test.ts` | Vitest ＋ Testcontainers の PostgreSQL |
| 利用の流れ（E2E） | `tests/e2e/**/<名前>.spec.ts` | Playwright |

## テストの書き方

### 共通
- テストは互いに独立させる。データはテストの中で作り、ほかのテストの結果に頼らない。
- 名前・メールアドレスなど一意の値は、テストごとに違う値を作る（同じ DB を使うほかのテストとぶつからないように）。
- 時刻に関わる処理（催促・期限・期限付き URL）は、`vi.useFakeTimers()`・`vi.setSystemTime()` で時刻を固定して確かめる。
- 外部のサービス（メール・Web Push・写真の保存先）は偽物にする。本物の本番サービスにはつながない。
- `.only`・`.skip` を付けたままコミットしない。

### 画面の部品・画面
- 利用者と同じように、クリック・入力して確かめる（`@testing-library/user-event`）。
- 要素は**画面に見える文字・役割**で探す（`getByRole('button', { name: '送信' })`・`getByLabelText('本文')`）。クラス名や内部の state では探さない。
- スマートフォンの画面が主なので、下のタブなど、スマートフォンでだけ出るものは、画面の幅を変えて確かめる。

### サーバー・権限・RLS（いちばん手厚くする）
- **権限表のテスト**：要件定義書 4.1 の権限表を、ロール × 操作の表としてテストのデータに書き、すべての組み合わせで「できる」「できない（404）」を確かめる。API を足したら、この表に足す。
- **RLS のテスト**：サーバーの処理を通さずに、アプリと同じ DB のユーザーで直接問い合わせ、ほかの部門の行・参加していないトークの行が返らないことを確かめる。接続先は `useTestDatabase()` の `appUserUrl`（`db` は DB の持ち主なので、RLS がかからない）。例：`tests/server/db/access.test.ts`
- DB は、`tests/support/database.ts` の `useTestDatabase()` で、テストのファイルごとに新しいものを使う。利用者・部門は `tests/support/factories.ts` の `createUser`・`createDepartment` で作る。
- API は、`tests/support/api.ts` の `useTestApi()` で、ログインの確かめ・エラーの形も含めて呼ぶ。`server/api/` に足したファイルは自動で読み込まれ、「ログインしていないと 401」も自動で確かめられる（`tests/server/api/conventions.test.ts`）。ログインできる人は `createMember` で作る。
- DB が断ることを確かめるときは、**どの制約で断られたか**まで確かめる（ほかの理由の失敗を、成功と取り違えないため）。
- サーバーのテストだけを動かす：`pnpm exec vitest run --project server`
- 見る権限のないデータは 403 ではなく 404 になることを確かめる。
- 写真：見てよくない人に期限付きの URL を渡さないこと、位置情報が消えていること、境目（4 枚と 5 枚、5MB と 5MB＋1 バイト）。
- 事務局が 0 人になる操作・部門の閉鎖などのトランザクションは、同時に行ったとき・途中で失敗したときを確かめる。

### テストの強さを確かめる
- テストを書いたら、確かめたい箇所のコードを**一時的に壊して**、テストが失敗することを確かめる。失敗しなければテストが弱いので直す。
- 壊したコードは必ず元に戻す（`git diff` で戻ったことを確かめる）。

## CI が落ちたとき
```bash
gh pr checks <PR番号>
gh run view <run-id> --log-failed
```
- まず手元で同じコマンドを再現する。
- DB を使うテストは CI でも Testcontainers を使う（GitHub Actions の ubuntu-latest には Docker が入っている）。

## 注意
- チェックを通すためだけに、警告の抑制・ルールの無効化・テストの削除や `skip` をしない。
- どうしても ESLint のルールを外すときは、その行の直前に理由を書く：`// eslint-disable-next-line <ルール名> -- 理由`
- 開発サーバーを起動する場合は `dev-servers` スキルに従い、既定のポートを使う。
