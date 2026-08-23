# Stripe Terminal ワークショップ

ViteとVanilla JavaScriptで作られたStripe Terminalワークショップの完成版です。
WebとCapacitorアプリでStripe Terminalによるテスト決済を実行できます。

## 開発

```sh
npm install
npm run dev
```

プロダクションビルドは次のコマンドで確認できます。

```sh
npm run build
```

## Capacitor・Android・iOS

Capacitor 8とAndroid・iOSプロジェクトは設定済みです。

- App ID: `com.capacitor.stripe.devices`
- App name: `app-on-devices`
- Web directory: `dist`
- Android build requirement: JDK 21

`android:build` はmacOSにインストールされたJDK 21を自動検出します。
見つからない場合は、JDK 21をインストールしてから再実行してください。

WebアプリをビルドしてAndroidへ同期します。

```sh
npm run cap:sync
```

Stripe Terminalへ提出できる署名済みRelease APKを作成する場合は
次のコマンドを実行します。

```sh
npm run android:build
```

生成先:

```text
android/app/build/outputs/apk/release/app-release.apk
```

iOSを同期してビルドします。

```sh
npm run cap:sync:ios
npm run ios:build
```

Tap to Pay開発環境はAngularデモと同様にStripeのテストモードを使用します。
Appleの`com.apple.developer.proximity-reader.payment.acceptance` entitlementは
使用しません。

## Stripe Terminal連携

このワークショップは [Capacitor Stripe Terminal プラグイン](https://docs.rdlabo.dev/projects/capacitor-stripe-terminal) を利用しています。プラグインのソースコードは [capacitor-community/stripe](https://github.com/capacitor-community/stripe) で確認できます。

Terminal連携は `src/terminal-handlers.js` に集約しています。

- `initializeTerminal()` — Stripe Terminalの初期化、Readerの検索・接続
- `requestPayment()` — PaymentIntentの作成、PaymentMethodの収集、決済の確定

依存関係やネイティブプロジェクトを更新した場合はAndroidへ反映します。

```sh
npx cap sync android
```

最初の画面で選択された接続方式は、両方の関数へ `mode` として渡されます。

- `tap-to-pay-simulated`
- `tap-to-pay-development`
- `internet-simulated`
- `internet-development`
- `app-on-devices`

`internet-development` は疑似動作しません。PCブラウザまたはCapacitorアプリから
当日割り当てられたオンラインのStripe Reader S700実機を検索して接続します。

`tap-to-pay-development` はiOSまたはAndroidのネイティブ実機上で
Stripe Terminal SDKのテストモードを動かします。物理カードをNFCで読み取る
本番のTap to Payではありません。

Webの`internet-simulated`では、Community Plugin経由でStripe Terminalの
Simulated Readerへ接続し、テスト用PaymentIntentの作成から決済確定まで実行します。

Tap to PayとApps on DevicesをWebで選択した場合は、対応するネイティブ環境が
必要なため、画面上の動作のみをシミュレーションします。

`requestPayment()` に渡される値は次の形式です。

```js
{
  amount: 1250,   // 最小通貨単位。USDの場合は$12.50
  currency: 'usd',
  mode: 'app-on-devices'
}
```

公開Dev環境は米国のStripeテストアカウントとTerminalロケーションを使用するため、
全モードで金額をUSD表示し、PaymentIntentの通貨を`usd`で作成します。

APIのURL、Terminal Location ID、通貨などのデモアカウント固有情報は
`src/config.js`に集約しています。別のStripeアカウントを使用する場合は、
講師または運営担当者がこのファイルの値を変更してください。
通常、ワークショップ参加者が編集する必要はありません。

## Maintainers

- [rdlabo](https://rdlabo.dev/)
