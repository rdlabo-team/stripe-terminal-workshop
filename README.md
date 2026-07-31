# Stripe Terminal ワークショップ

ViteとVanilla JavaScriptで作られたStripe Terminalワークショップのスターターキットです。
画面とCapacitor設定は用意済みです。`src/terminal-handlers.js`のTODOを順番に進め、
Stripe Terminalの初期化からテスト決済の確定までを実装します。

## 1. セットアップ

Node.js 22以降を使用します。

```sh
npm install
npm run dev
```

ブラウザに画面が表示されることを確認してください。この時点ではStripe Terminalプラグインを
インストールしていないため、Terminal APIを使う操作はまだ実行できません。

## 2. Stripe Terminalプラグインのインストール

```sh
npm install @capacitor-community/stripe-terminal
```

`src/terminal-handlers.js`を開き、`TODO 1`のimportと接続方式表のコメントアウトを解除します。

AndroidまたはiOSで動かす場合は、使用するプラットフォームの手順だけを実行します。
プラットフォームの追加は最初の一度だけです。

Android:

```sh
npx cap add android
npm run cap:sync:android
```

iOS:

```sh
npx cap add ios
npm run cap:sync:ios
```

## 3. Terminal APIの配線

`src/terminal-handlers.js`のTODOを番号順に進めます。TODO 2〜6ではAPI呼び出しの
コメントアウトを解除し、その直後にある案内用の`throw new Error(...)`を削除します。

1. `StripeTerminal.initialize()`でTerminal SDKを初期化する
2. `discoverReadersOnce()`でReaderを検索する
3. `StripeTerminal.connectReader()`でReaderへ接続する
4. `StripeTerminal.collectPaymentMethod()`で支払い方法を収集する
5. `StripeTerminal.confirmPaymentIntent()`で決済を確定する

Webの「インターネット（シミュレーション）」では、Community Plugin経由でStripe Terminalの
Simulated Readerへ接続します。PaymentIntentの作成から決済確定まで実行できれば完成です。

Tap to PayとApps on DevicesをWebで選択した場合は、対応するネイティブ環境が必要なため、
画面上の動作のみをシミュレーションします。

## 接続方式

- `internet-simulated` — WebまたはネイティブのSimulated Reader
- `tap-to-pay-simulated` — Tap to Payの画面シミュレーション
- `internet-development` — 当日割り当てられたS700実機
- `tap-to-pay-development` — iOSまたはAndroid実機のTap to Payテストモード
- `app-on-devices` — Stripe Reader上で動作するApps on Devices

公開Dev環境は米国のStripeテストアカウントを使用するため、金額はUSDで表示されます。
APIのURLやTerminal Location IDなどの運営用設定は`src/config.js`に集約しています。
通常、参加者がこのファイルを変更する必要はありません。

## 動作確認

```sh
npm run fmt:check
npm run lint
npm test
npm run build
```

AndroidとiOSの両方を追加した場合は、まとめて同期できます。

```sh
npm run cap:sync
```

ネイティブIDEで開く場合は、使用する方だけを実行します。

```sh
npx cap open android
npx cap open ios
```

Capacitor設定:

- App ID: `com.capacitor.stripe.devices`
- App name: `app-on-devices`
- Web directory: `dist`
