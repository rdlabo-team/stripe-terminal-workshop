// ワークショップで使用するStripeデモアカウント固有の設定です。
// 別のStripeアカウントを使用する場合は、このファイルだけを書き換えます。
export const API_BASE_URL = 'https://j3x0ln9gj7.execute-api.ap-northeast-1.amazonaws.com/dev/';

export const LOCATION_ID_BY_MODE = {
  'tap-to-pay-simulated': 'tml_FOUOdQVIxvVdvN',
  'tap-to-pay-development': 'tml_FOUOdQVIxvVdvN',
  'internet-simulated': 'tml_FOUOdQVIxvVdvN',
  'internet-development': 'tml_FOUOdQVIxvVdvN',
  'app-on-devices': 'tml_GLtRqww2teK7X0',
};

// 公開デモAPIは米国のStripeテストアカウントを使用します。
export const PAYMENT_CURRENCY = 'usd';
export const PAYMENT_LOCALE = 'en-US';
