---
name: dev-servers
description: 開発環境（Docker Compose の PostgreSQL・S3 互換のエミュレーター・Mailpit、Nuxt のアプリ、ワーカー）を起動・再起動するときに使う。ポート競合の解消と、既定ポートでの起動手順を定める。「サーバーを起動して」「画面を確認したい」「ポートが使われている」などで使用する。
---

# 開発環境の起動

## ルール
- 起動するポートは**必ず既定のポート**にする。別のポートへ逃がさない（CLAUDE.md 5 章）。

  | もの | ポート |
  |------|-------|
  | Nuxt のアプリ | **3000** |
  | PostgreSQL | **5435** |
  | S3 互換のエミュレーター | **9092** |
  | Mailpit | **8025**（画面）・**1025**（SMTP） |
  | E2E テストのアプリ | **3100**（`pnpm test:e2e` が自分で起動して止める。スキル `quality-check`） |

- 理由：`.env` の接続先・招待メールのリンク・Web Push の設定がこのポートを前提にしている。別のポートで起動すると、つながらなかったり、メールのリンクが開けなかったりする。
- Nuxt の開発サーバーは、3000 が使われていると**黙ってほかのポートで起動する**ことがある。起動する前に必ずポートを空け、起動したあとにログの URL が `:3000` かを確かめる。
- ポートが使用中なら、**占有しているプロセスを停止してから**起動する。

## 手順
1. Docker Desktop が起動していることを確かめる（`docker info` が成功する）。
2. DB などを起動する：`docker compose up -d --wait`（PostgreSQL・S3 互換のエミュレーター・Mailpit）。
   - これらは Docker のコンテナなので、ポートの解放（`free-port.ps1`）の対象にしない。
3. 3000 を空ける：
   `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/free-port.ps1 -Port 3000`
   - 空いていれば何もしない。使用中なら占有しているプロセスを PID 指定で停止する。
   - 止められなかった場合は、ユーザーに伝えて判断を仰ぐ。
4. マイグレーションを適用する（DB を作り直したとき・マイグレーションを足したとき）：`pnpm db:migrate`
   - 接続先は `.env` の `MIGRATION_DATABASE_URL`（DB の持ち主）。アプリ用のユーザー `app_user`・ログイン用のユーザー `app_auth` も、`DATABASE_URL`・`AUTH_DATABASE_URL` に書いたパスワードで作る。`.env` がなければ `.env.example` をコピーして作る。適用済みのものは飛ばすので、何度動かしてもよい。
   - デモの人を入れる（利用者が 1 人もいないときだけ入る）：`pnpm db:seed`。パスワードはすべて `password123`。事務局 `jimu@example.com`・指導者 `coach@example.com`・保護者 `parent@example.com`・子 `sakura01`・会員 `member@example.com`
   - 事務局が 1 人もいない DB で、最初の事務局を招待する：`pnpm office:invite <メールアドレス>`（メールは Mailpit に届く。デモの人を入れた DB では、事務局がいるので何もしない）
5. Nuxt のアプリを起動する：`pnpm dev`
   - ログに `http://localhost:3000` が出ることを確かめる。ほかのポートが出たら、止めて手順 3 からやり直す。
6. 通知・催促を確かめるときだけ、ワーカーも起動する：`pnpm worker:dev`
7. 送られたメールは http://localhost:8025 （Mailpit）で見る。
8. 確認が終わったら、**自分で起動したサーバーだけ**を止める（ポート番号から PID を特定して停止する）。Docker のコンテナは、ユーザーに頼まれない限り止めない。

> `pnpm dev` は `package.json` にある。`pnpm db:migrate`・`pnpm db:seed` も同じ。`pnpm worker:dev` はワーカーを作る Issue で作る。作ったら、ここと実際の名前を合わせる。
> PowerShell から pnpm を動かすときは `pnpm.cmd` と書く（`pnpm` だと pnpm.ps1 が実行ポリシーで止まる）。

## してはいけないこと
- `--port` / `-p`、`PORT` / `NUXT_PORT` / `NITRO_PORT` で別のポートにすること（`.claude/hooks/guard-ports.ps1` がブロックする）。
- `taskkill /IM node.exe` のように、プロセス名で無関係なプロセスまで止めること。必ず PID で止める。
- ほかのプロジェクトの DB（5433・5434）や、ローカルの PostgreSQL（5432）を止めること。
