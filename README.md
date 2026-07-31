# Stripe Terminal Workshop Starter

ViteとVanilla JavaScriptで作られたStripe Terminalワークショップ用のスターターです。
Stripe Terminalをまだ配線していない状態でも、金額入力から疑似決済、レシート選択まで
すべての画面を操作できます。

## 開発

```sh
npm install
npm run dev
```

プロダクションビルドは次のコマンドで確認できます。

```sh
npm run build
```

## Capacitor / Android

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

## ワークショップで編集するファイル

基本的に編集するのは `src/terminal-handlers.js` だけです。

- `initializeTerminal()` — Stripe Terminalの初期化、Readerの検索・接続
- `requestPayment()` — PaymentIntentの作成、PaymentMethodの収集、決済の確定

最初はどちらも何もしない空実装です。`@capacitor-community/stripe-terminal` の
インストールとimportもワークショップ内で行います。

プラグインをインストールした後は、Androidプロジェクトへ反映します。

```sh
npx cap sync android
```

最初の画面で選択された接続方式は、両方の関数へ `mode` として渡されます。

- `tap-to-pay-simulated`
- `internet-simulated`
- `internet-development`
- `app-on-devices`

アプリの画面遷移は空実装でも動きます。`requestPayment()` が正常終了するとレシート画面へ進み、
例外を投げた場合はエラーダイアログを表示します。

`requestPayment()` に渡される値は次の形式です。

```js
{
  amount: 1250,   // 最小通貨単位。USDの場合は12.50ドル
  currency: 'USD',
  mode: 'app-on-devices'
}
```
