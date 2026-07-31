/**
 * Stripe Terminal workshop
 * ========================
 * ワークショップでは、このファイルだけを編集します。
 *
 * 最初はどちらも何もしないため、Stripe Terminalをインストールしていなくても
 * アプリの全画面を操作して、疑似決済を完了できます。
 */

/**
 * 選択された方式でStripe Terminalを初期化し、Readerへ接続します。
 *
 * @param {{
 *   mode: 'tap-to-pay-simulated' | 'internet-simulated' | 'internet-development' | 'app-on-devices'
 * }} options
 *
 * TODO(workshop):
 * 1. @capacitor-community/stripe-terminal をimportする
 * 2. StripeTerminal.initialize(...) を呼ぶ
 * 3. Readerを検索して接続する
 */
export async function initializeTerminal({ mode }) {
  void mode
}

/**
 * 現在の金額で決済を実行します。
 *
 * @param {{
 *   amount: number,
 *   currency: string,
 *   mode: 'tap-to-pay-simulated' | 'internet-simulated' | 'internet-development' | 'app-on-devices'
 * }} payment
 * amountは最小通貨単位（USDの場合はセント）です。
 *
 * TODO(workshop):
 * 1. PaymentIntentを作成する
 * 2. PaymentMethodを収集する
 * 3. PaymentIntentを確定する
 */
export async function requestPayment({ amount, currency, mode }) {
  void amount
  void currency
  void mode
}
