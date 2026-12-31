<div align="center">

<img src="public/icons/192.png" width="72" height="72" alt="">

# Resender

自分の [Resend](https://resend.com) のAPIキーで、独自ドメインのメールを読み書きするWebメールクライアント

[English](README.md) | **日本語**

</div>

個人が開発しているもので、Resendの公式サービスではありません。画面は日本語と英語に対応しています。

公開中のサイト: https://resender.aki.sh （新規登録は100人まで）

<img src="public/lp/ja/app-light.webp" width="100%" alt="Resenderの受信トレイ">

## できること

- 受信、送信、返信、転送、予約送信、送信の取り消し
- アドレスごとの受信箱、ラベル、自動振り分け、スヌーズ、検索
- 添付の画像、PDF、テキストをその場で表示
- 配達結果の確認、閉じていても届く通知
- 迷惑メールの判定、差出人のブロック、メルマガの配信停止
- Gmailなどからのメールの取り込み（mbox、eml）と、mboxでの書き出し
- 連絡先と、不在時の自動返信
- 認証アプリと復旧コードによる2段階認証。ログイン中の端末の一覧と、新しいログインのお知らせメール

## APIキーとメールの扱い

| もの | 扱い | コード |
|---|---|---|
| Resend APIキー、Webhookシークレット | AES-256-GCMで暗号化して保存する。ユーザーIDを結び付けているので、ほかの人の行に移しても復号できない。登録後はブラウザに返さない | `encrypt` / `decrypt`（`functions/src/lib.js`） |
| 件名、本文、添付ファイル、下書き、定型文 | 利用者ごとの公開鍵で暗号化して保存する（ECDH P-256、HKDF、AES-256-GCM）。秘密鍵はパスワードと回復キー（任意）で閉じてあり、サーバーでは開けない | `functions/src/seal.js` |
| パスワード | ブラウザの中で、ログイン用の値と、秘密鍵を開く鍵に分ける（PBKDF2）。サーバーに送るのはログイン用の値だけ | `readPassword`（`functions/src/seal.js`） |
| 検索 | サーバーは本文を読めないので、ブラウザの中で探す。控えは暗号化してブラウザに置き、ログアウトで消す | `src/lib/mail-store.ts` |
| 利用の制限 | メールで届くコードでアドレスの確認が済むまで使えない。操作の回数にも利用者ごとの上限がある | `functions/src/guard.js` |
| 届いたWebhook | Resendの署名を確かめてから処理する | `verifySignature`（`functions/src/inbound.js`） |
| HTMLメール | スクリプトの動かない枠に表示し、外部の画像は選ぶまで読み込まない | `src/ui/components/email-content.tsx` |

サーバーを管理する人も、保存したメールの中身は読めません。ただし、守れないものもあります。

- 受信と送信の処理をする間は、サーバーが内容を扱う。Resendにも、Resendが定める期間だけメールが残る
- 差出人、宛先、日時、フォルダー、ラベル、添付の大きさ、連絡先、署名、自動振り分けの条件、自動返信の文面は暗号化していない
- APIキーを開く鍵はサーバーにある
- サーバーを管理する人がサイトのプログラムを書き換えれば、パスワードを盗める
- 弱いパスワードは、保存した鍵を持つ人に総当たりで破られうる。そのため12文字以上にしている

これらも避けたい場合は、自分のサーバーで動かしてください。回復キーがないままパスワードを忘れると、それまでに保存したメールは誰にも開けません。

## 動かし方

Node.js 24と、Appwrite 2.8（セルフホスト）が必要です。

1. `npm install`
2. `.env.example` を `.env.local` にコピーし、接続情報と公開するURLを書く
3. `npm run appwrite:schema`（テーブルと保存先を作る）
4. `npm run appwrite:deploy`（関数をデプロイする。初回に鍵を作り、`.env.local` へ書き込む）
5. `npm run appwrite:emails`（確認コード、パスワード再設定、ログインのお知らせのメールの文面を登録し、お知らせをオンにする）
6. `npm run appwrite:add-user -- you@example.com`（アカウントを作る）
7. `npm run dev`

1人が保存できる容量は500MBです。変えるときは `.env.local` に `STORAGE_LIMIT_MB` を書き、手順4をもう一度実行します。

最初は新規登録を閉じています。開くときは `VITE_SIGNUP_OPEN=true` を書き、手順4をもう一度実行して、画面を作り直します。アカウントは関数 `signup` が `MAX_USERS` 人まで作ります。機械での登録を防ぐには、Turnstileの鍵を設定します。関数を通さずに登録されないように、Appwriteのユーザー数の上限は1のままにしてください。`src/locales/legal/` の利用規約とプライバシーポリシーは resender.aki.sh のものなので、自分のものに差し替えてください。

`RESEND_CONFIG_ENC_KEY` を失うと、保存済みのAPIキーを復号できません。安全な場所に控えてください。

パスワードはログイン画面の「パスワードを忘れた場合」から決めます。AppwriteにSMTPの設定が必要です。

### 本番

```sh
docker build -t resender-web \
  --build-arg VITE_APPWRITE_ENDPOINT=https://appwrite.example.com/v1 \
  --build-arg VITE_APPWRITE_PROJECT_ID=... \
  --build-arg APPWRITE_HOST=appwrite.example.com .
```

新規登録を開くときは、`VITE_SIGNUP_OPEN` と `VITE_TURNSTILE_SITE_KEY` も渡します。

監視には、サイトが動いていれば応答する `/healthz` と、受信用の関数がデータベースを読めれば応答する `/health/mail` を使えます。[Kener](https://kener.ing) で `resender-web` と `resender-mail` というタグを付けて見張る場合は、`VITE_STATUS_PAGE=true` と、Kenerの `monitor-bars` のアドレスを `STATUS_JSON_URL` に渡すと、結果を `/status` に表示します。

コンテナは8080番で画面を配信し、`/webhooks/resend` を受信用の関数へ中継します。`resender-inbound.functions.<APPWRITE_HOST>` がAppwriteに届くようにしてください。

## 構成

| 場所 | 役割 |
|---|---|
| `src/` | 画面（React、TypeScript、Tailwind CSS） |
| `src/locales/`、`functions/src/locales/` | 言語ごとの文言。言語を足すときは `en` をコピーして訳し、`src/lib/i18n.ts` と `functions/src/i18n.js` に登録する |
| `src/demo/` | トップページの見本。同じ画面を、サーバーの代わりにメモリー上の見本のメールで動かす。言語を足すときは、ここの見本のメールも用意する |
| `functions/src/api.js` | ログインした人からの操作（設定、送信、整理） |
| `functions/src/inbound.js` | ResendのWebhook（受信と配達結果） |
| `functions/src/wake.js` | 5分ごとの処理（スヌーズ、返信のつながり） |
| `functions/src/signup.js` | アカウントの作成（機械での登録の防止、人数の上限） |
| `functions/src/clean.js` | 1日1回の処理（使われていないファイルと、登録から7日たっても確認されないアカウントの削除） |
| `functions/src/seal.js`、`parts.js` | メールの暗号化。サーバーとブラウザの両方で使う |
| `scripts/` | Appwriteのテーブル作成と関数のデプロイ、暗号化を始める前のメールの移行（`encrypt-old-mail.mjs`） |
| `deploy/`、`Dockerfile` | 画面の配信 |

## 開発

- `npm run lint`、`npm run build`
- `npm test`（暗号化、添付の削除、容量計算、メールの一括操作をオフラインで確認）
- `npx playwright install chromium firefox webkit --only-shell` の後に `npm run test:ui`（ローカルのデモとテスト用の応答を使用）
- `npm run test:functions` は `.env.local` のAppwriteに毎回専用DBとバケットを作成し、終了時に削除します。ユーザー管理は同じプロジェクトで一時アカウントを使います。DB・バケットを作成・削除できるキーが必要です。強制終了時はログの `qa_` で始まるIDを確認してください。
- 関数の依存関係は `functions/package-lock.json` で固定します。更新時は `functions/` で `npm install` を実行し、ロックファイルも含めてください。

## ライセンス

[MIT](LICENSE)。ただし `public/resend/` のロゴは[Resend](https://resend.com/design/brand/logo)のものです。`public/earth/` の地球の画像は、NASAの衛星写真（パブリックドメイン）から作りました。ResenderはResendの公式サービスではありません。
