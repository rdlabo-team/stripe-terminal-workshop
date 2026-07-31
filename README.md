# Stripe Terminal ワークショップ

ViteとVanilla JavaScriptで作られたStripe Terminalワークショップの完成版です。
Webでは疑似決済、AndroidではStripe Terminalによる実決済を実行できます。

## 開発

```sh
npm install
npm run dev
```

プロダクションビルドは次のコマンドで確認できます。

```sh
npm run build
```

## Capacitor・Android

Capacitor 8とAndroidプロジェクトはスターターへ設定済みです。

- App ID: `com.capacitor.stripe.devices`
- App name: `app-on-devices`
- Web directory: `dist`
- Android build requirement: JDK 21

WebアプリをビルドしてAndroidへ同期します。

```sh
npm run cap:sync
```

デバッグAPKまで作成する場合は次のコマンドを実行します。

```sh
npm run android:build
```

生成先:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

## Stripe Terminal連携

Terminal連携は `src/terminal-handlers.js` に集約しています。

- `initializeTerminal()` — Stripe Terminalの初期化、Readerの検索・接続
- `requestPayment()` — PaymentIntentの作成、PaymentMethodの収集、決済の確定

依存関係やネイティブプロジェクトを更新した場合はAndroidへ反映します。

```sh
npx cap sync android
```

最初の画面で選択された接続方式は、両方の関数へ `mode` として渡されます。

- `tap-to-pay-simulated`
- `internet-simulated`
- `internet-development`
- `app-on-devices`

`internet-development` は疑似動作しません。PCブラウザまたはCapacitorアプリから
当日割り当てられたオンラインのStripe Reader S700実機を検索して接続します。

Webではシミュレーション方式のみReaderなしで画面遷移を確認できます。
インターネット開発環境とAndroidでは公開Dev環境を使い、`requestPayment()` が
正常終了するとレシート画面へ進みます。

`requestPayment()` に渡される値は次の形式です。

```js
{
  amount: 1250,   // 最小通貨単位。JPYの場合は1,250円
  currency: 'jpy',
  mode: 'app-on-devices'
}
```
