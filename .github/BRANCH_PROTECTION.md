# GitHub ブランチ保護設定（main）

リポジトリ: `yosten1595/sports-club-app`（**public**）

SNSーapp は非公開のリポジトリ（GitHub Free）だったため、ブランチ保護を使えず、決まりだけで守っていた。このリポジトリは公開なので、**GitHub Free でもブランチ保護を使える**。決まり（CLAUDE.md）とフック（`.claude/hooks/`）に加えて、GitHub 側でも機械的に止める。

## 今の状態：段階 1・2 を適用済み（2026-12-19）

設定を変えるときは、ユーザーが内容を確かめてから適用する（Claude は勝手に適用しない）。

| 段階 | 内容 | いつ | 状態 |
|------|------|------|------|
| 1 | PR 必須・force push 禁止・ブランチ削除禁止・管理者にも適用・マージ方式 | すぐに適用できる | 適用済み（2026-12-19、#3） |
| 2 | CI のチェックを必須にする | CI（`.github/workflows/`）を作り、PR で一度動いたあと | 適用済み（2026-12-19、#13。`e2e` は 2027-01-01、#97） |

## 段階 1：PR 必須・force push 禁止

| 設定 | 値 |
|---|---|
| Pull Request 必須 | 有効（承認 0 件。個人開発のため自分でマージしてよい。直接 push だけを禁止） |
| force push | 禁止 |
| ブランチ削除 | 禁止 |
| 管理者にも適用（enforce_admins） | 有効 |
| 会話の解決を必須 | 有効 |
| マージ後のブランチ自動削除 | 有効 |
| マージ方式 | Squash merge のみ |

適用コマンド:

```sh
gh api -X PUT repos/yosten1595/sports-club-app/branches/main/protection --input - <<'JSON'
{
  "required_status_checks": null,
  "enforce_admins": true,
  "required_pull_request_reviews": { "required_approving_review_count": 0 },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "required_conversation_resolution": true
}
JSON

gh repo edit yosten1595/sports-club-app --delete-branch-on-merge \
  --enable-squash-merge --enable-merge-commit=false --enable-rebase-merge=false
```

## 段階 2：CI のチェックを必須にする

必須のチェックは **`quality-check`** と **`e2e`**（どちらも `.github/workflows/ci.yml` のジョブ名）。段階 1 のコマンドの `"required_status_checks": null` を次に置き換えて実行した。CI のジョブ名を変える・ジョブを足すときは、ここと設定の両方を直す（直さないと、名前の変わったチェックを待ち続けてマージできなくなる）。

```json
"required_status_checks": {
  "strict": true,
  "contexts": ["quality-check", "e2e"]
},
```

`e2e` は、E2E テストを CI に入れたあと（#95）に足した。必須のチェックだけを変えるときは、次のコマンドを使う（ほかの保護の設定は変わらない。`15368` は GitHub Actions の番号で、ほかのアプリが同じ名前のチェックを付けても成功と数えないため）。

```sh
gh api -X PATCH repos/yosten1595/sports-club-app/branches/main/protection/required_status_checks --input - <<'JSON'
{
  "strict": true,
  "checks": [
    { "context": "quality-check", "app_id": 15368 },
    { "context": "e2e", "app_id": 15368 }
  ]
}
JSON
```

- `strict: true` は「main の最新を取り込んでからでないとマージできない」。
- 手動でだけ動かすワークフローを作ったときは、PR に結び付かないので、必須チェックにしない。

## マージの決まり（ブランチ保護を適用したあとも守る）

1. マージする前に、PR の画面で CI のチェックがすべて ✅（成功）かを見る。
2. ❌（失敗）や実行中のときはマージしない。失敗したら、その PR の中で直してから CI をもう一度通す。
3. Claude は PR を作ったら CI の完了を待ち（`gh pr checks <番号> --watch`）、すべて成功してからマージを依頼する。マージはユーザーが行う。
4. main への push でも CI が動く。main で ❌ になったら、Issue を作って最優先で直す。
