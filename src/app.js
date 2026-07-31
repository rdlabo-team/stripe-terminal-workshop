import { initializeTerminal, requestPayment } from './terminal-handlers.js';
import { Capacitor } from '@capacitor/core';
import stripeLogo from './assets/stripe_logo.svg';
import { PAYMENT_CURRENCY, PAYMENT_LOCALE } from './config.js';

const routes = new Set(['home', 'amount', 'receipt', 'email']);
const MINIMUM_AMOUNT = 50;
const MAXIMUM_AMOUNT_LENGTH = 8;
const isNativePlatform = Capacitor.isNativePlatform();
const platform = Capacitor.getPlatform();
const terminalModes = [
  ['internet-simulated', 'インターネット（シミュレーション）'],
  ['tap-to-pay-simulated', 'Tap to Pay（シミュレーション）'],
  ['internet-development', 'インターネット（開発環境・S700実機）'],
  ['tap-to-pay-development', 'Tap to Pay（開発環境・実機）'],
  ['app-on-devices', 'App on Devices'],
];

const state = {
  route: routeFromHash(),
  amountInput: '0',
  terminalMode: 'tap-to-pay-simulated',
  initializationPending: false,
  paymentPending: false,
  error: '',
  activities: [],
};

let root;
let challengeInterval;
let challengeStartTime = 0;
let challengeElapsedMs = 0;

export function startApp(element) {
  root = element;
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  window.addEventListener('hashchange', onHashChange);

  render();
}

function routeFromHash() {
  const route = window.location.hash.replace(/^#\/?/, '');
  return routes.has(route) ? route : 'home';
}

function onHashChange() {
  state.route = routeFromHash();
  state.error = '';
  if (state.route === 'home') {
    state.amountInput = '0';
  }
  render();
}

function navigate(route, { replace = false } = {}) {
  const nextHash = `#/${route}`;
  if (replace) {
    history.replaceState(null, '', nextHash);
    onHashChange();
  } else if (window.location.hash === nextHash) {
    onHashChange();
  } else {
    window.location.hash = nextHash;
  }
}

async function onClick(event) {
  const target = event.target.closest('[data-action]');
  if (!target || target.disabled) {
    return;
  }

  const { action, value } = target.dataset;

  if (action === 'new-payment') {
    state.activities = [];
    reportActivity(`接続方式: ${terminalModeLabel(state.terminalMode)}`, 'complete', 'system');
    state.initializationPending = true;
    render();
    try {
      await initializeTerminal({
        mode: state.terminalMode,
        report: reportActivity,
      });
      state.initializationPending = false;
      navigate('amount');
    } catch (error) {
      state.initializationPending = false;
      showTerminalError(error);
    }
  } else if (action === 'back') {
    navigate(value || 'home');
  } else if (action === 'digit') {
    appendDigit(value);
  } else if (action === 'backspace') {
    state.amountInput = state.amountInput.length === 1 ? '0' : state.amountInput.slice(0, -1);
    render();
  } else if (action === 'request-payment') {
    openChallengePrompt();
  } else if (action === 'skip-challenge') {
    closeDialog('challenge-prompt');
    await completePayment();
  } else if (action === 'accept-challenge') {
    closeDialog('challenge-prompt');
    openChallenge();
  } else if (action === 'start-challenge') {
    startChallenge();
  } else if (action === 'stop-challenge') {
    stopChallenge();
  } else if (action === 'finish-challenge') {
    const success = target.dataset.success === 'true';
    if (success) {
      const discountedAmount = Math.floor(Number.parseInt(state.amountInput, 10) / 2);
      state.amountInput = String(Math.max(discountedAmount, MINIMUM_AMOUNT));
    }
    clearChallengeTimer();
    closeDialog('challenge-dialog');
    await completePayment();
  } else if (action === 'email-receipt') {
    navigate('email');
  } else if (action === 'finish-payment') {
    navigate('home', { replace: true });
  } else if (action === 'send-email') {
    const form = root.querySelector('#email-form');
    if (form.reportValidity()) {
      navigate('home', { replace: true });
    }
  } else if (action === 'dismiss-error') {
    state.error = '';
    render();
  }
}

function onInput(event) {
  if (event.target.name === 'terminal-mode') {
    state.terminalMode = event.target.value;
    return;
  }

  if (event.target.id !== 'email') {
    return;
  }
  const sendButton = root.querySelector('[data-action="send-email"]');
  sendButton.disabled = !event.target.validity.valid;
}

function appendDigit(digit) {
  if (!/^\d$/.test(digit)) {
    return;
  }
  if (state.amountInput === '0') {
    state.amountInput = digit === '0' ? '0' : digit;
  } else if (state.amountInput.length < MAXIMUM_AMOUNT_LENGTH) {
    state.amountInput += digit;
  }
  render();
}

function amountInSmallestUnit() {
  return Number.parseInt(state.amountInput, 10) || 0;
}

function amountDisplay() {
  return new Intl.NumberFormat(PAYMENT_LOCALE, {
    style: 'currency',
    currency: PAYMENT_CURRENCY,
  }).format(amountInSmallestUnit() / 100);
}

function openChallengePrompt() {
  root.querySelector('#challenge-prompt').showModal();
}

function openChallenge() {
  resetChallengeView();
  root.querySelector('#challenge-dialog').showModal();
}

function closeDialog(id) {
  root.querySelector(`#${id}`)?.close();
}

function resetChallengeView() {
  clearChallengeTimer();
  challengeElapsedMs = 0;
  root.querySelector('#challenge-content').innerHTML = challengeMarkup({
    running: false,
    elapsedMs: 0,
  });
}

function startChallenge() {
  clearChallengeTimer();
  challengeStartTime = performance.now();
  updateChallenge(true);
  challengeInterval = window.setInterval(updateChallengeTimer, 50);
}

function stopChallenge() {
  if (!challengeInterval) {
    return;
  }
  challengeElapsedMs = performance.now() - challengeStartTime;
  clearChallengeTimer();
  const success = Math.abs(challengeElapsedMs - 15000) <= 100;
  root.querySelector('#challenge-content').innerHTML = challengeMarkup({
    running: false,
    elapsedMs: challengeElapsedMs,
    finished: true,
    success,
  });
}

function updateChallenge(running) {
  challengeElapsedMs = performance.now() - challengeStartTime;
  root.querySelector('#challenge-content').innerHTML = challengeMarkup({
    running,
    elapsedMs: challengeElapsedMs,
  });
}

function updateChallengeTimer() {
  challengeElapsedMs = performance.now() - challengeStartTime;
  const timer = root.querySelector('#challenge-content .timer');
  if (!timer) {
    return;
  }

  const seconds = challengeElapsedMs / 1000;
  const hidden = seconds > 10 && seconds < 15;
  timer.classList.toggle('timer-hidden', hidden);
  timer.textContent = hidden ? '???' : `${seconds.toFixed(2)} 秒`;
}

function clearChallengeTimer() {
  if (challengeInterval) {
    window.clearInterval(challengeInterval);
  }
  challengeInterval = undefined;
}

async function completePayment() {
  if (state.paymentPending) {
    return;
  }
  state.paymentPending = true;
  render();

  try {
    await requestPayment({
      amount: amountInSmallestUnit(),
      currency: PAYMENT_CURRENCY,
      mode: state.terminalMode,
      report: reportActivity,
    });
    state.paymentPending = false;
    navigate('receipt', { replace: true });
  } catch (error) {
    state.paymentPending = false;
    showTerminalError(error);
  }
}

function showTerminalError(error) {
  reportActivity('Terminalエラー', 'error');
  state.error = error instanceof Error ? error.message : 'Stripe Terminalでエラーが発生しました。';
  render();
}

function render() {
  clearChallengeTimer();
  root.innerHTML = `
    <div class="desktop-layout">
      <div class="app-shell">
        ${pageMarkup()}
      </div>
      ${activityPanelMarkup()}
    </div>
    ${challengePromptMarkup()}
    ${challengeDialogMarkup()}
    ${state.error ? errorDialogMarkup() : ''}
    ${
      state.initializationPending
        ? loadingMarkup('Terminalに接続しています...')
        : state.paymentPending
          ? loadingMarkup('決済処理中...')
          : ''
    }
  `;

  const errorDialog = root.querySelector('#error-dialog');
  if (errorDialog) {
    errorDialog.showModal();
  }
}

function reportActivity(label, status = 'complete', type = 'system') {
  const pending = [...state.activities]
    .reverse()
    .find((activity) => activity.label === label && activity.status === 'pending');

  if (pending && status !== 'pending') {
    pending.status = status;
  } else {
    state.activities.push({
      label,
      status,
      type,
      time: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    });
  }

  const panel = root?.querySelector('.activity-panel');
  if (panel) {
    panel.outerHTML = activityPanelMarkup();
    const list = root.querySelector('.activity-list');
    if (list) {
      list.scrollTop = list.scrollHeight;
    }
  }
}

function activityPanelMarkup() {
  return `
    <aside class="activity-panel" aria-label="Terminalの動作">
      <div class="activity-header">
        <div>
          <span class="activity-eyebrow">ワークショップコンソール</span>
          <h2>Terminalの動作</h2>
        </div>
        <span class="activity-live"><i></i> リアルタイム</span>
      </div>
      <div class="activity-mode">${terminalModeLabel(state.terminalMode)}</div>
      ${
        state.activities.length
          ? `<ol class="activity-list">
              ${state.activities.map(activityItemMarkup).join('')}
            </ol>`
          : `<div class="activity-empty">
              <span>◎</span>
              <p>リーダーを選択して決済を始めると、Terminalの処理がここに表示されます。</p>
            </div>`
      }
    </aside>
  `;
}

function activityItemMarkup(activity) {
  const icon =
    activity.status === 'pending' ? '<span class="activity-spinner"></span>' : activity.status === 'error' ? '!' : '✓';

  return `
    <li class="activity-item activity-item--${activity.status}">
      <span class="activity-icon">${icon}</span>
      <div>
        <strong>${escapeHtml(activity.label)}</strong>
        <span class="activity-meta">
          <b>${activityTypeLabel(activity.type)}</b>
          <time>${activity.time}</time>
        </span>
      </div>
    </li>
  `;
}

function activityTypeLabel(type) {
  return (
    {
      method: 'メソッド',
      event: 'イベント',
      system: 'システム',
    }[type] || type
  );
}

function terminalModeLabel(mode) {
  return (
    {
      'tap-to-pay-simulated': 'Tap to Pay · シミュレーション',
      'tap-to-pay-development': 'Tap to Pay · 実機',
      'internet-simulated': 'インターネット · シミュレーション',
      'internet-development': 'インターネット · S700実機',
      'app-on-devices': 'App on Devices',
    }[mode] || mode
  );
}

function pageMarkup() {
  if (state.route === 'amount') {
    return amountPage();
  }
  if (state.route === 'receipt') {
    return receiptPage();
  }
  if (state.route === 'email') {
    return emailPage();
  }
  return homePage();
}

function headerMarkup({ backTo, settings = false } = {}) {
  let action = '';
  if (backTo) {
    action = `<button class="icon-button" data-action="back" data-value="${backTo}" aria-label="戻る">‹</button>`;
  } else if (settings) {
    action = settingsButtonMarkup();
  }

  return `
    <header class="toolbar">
      ${action}
    </header>
  `;
}

function settingsButtonMarkup() {
  if (isNativePlatform && platform === 'android') {
    return '<a class="icon-button settings" href="stripe://settings/" aria-label="設定を開く">⚙</a>';
  }
  return '<button class="icon-button settings" type="button" aria-label="設定はAndroidネイティブアプリでのみ利用できます" disabled>⚙</button>';
}

function isTerminalModeAvailable(mode) {
  if (mode === 'tap-to-pay-development') {
    return isNativePlatform && ['ios', 'android'].includes(platform);
  }
  if (mode === 'app-on-devices') {
    return isNativePlatform && platform === 'android';
  }
  return true;
}

function homePage() {
  return `
    ${headerMarkup({ settings: true })}
    <main class="page home-page">
      <div class="home-heading">
        <h1 class="stripe-wordmark">
          <img src="${stripeLogo}" alt="Stripe">
        </h1>
        <p class="muted">Terminal サンプルアプリ</p>
      </div>
      <fieldset class="terminal-mode-picker">
        <legend>リーダーを選択</legend>
        ${terminalModes
          .map(([value, label]) => {
            const available = isTerminalModeAvailable(value);
            return `
              <label class="radio-option${available ? '' : ' radio-option--disabled'}">
                <input
                  type="radio"
                  name="terminal-mode"
                  value="${value}"
                  ${state.terminalMode === value ? 'checked' : ''}
                  ${available ? '' : 'disabled'}
                >
                <span>${label}</span>
              </label>
            `;
          })
          .join('')}
      </fieldset>
    </main>
    <footer class="footer">
      <button class="primary-button" data-action="new-payment">新しい決済</button>
    </footer>
  `;
}

function amountPage() {
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  return `
    ${headerMarkup({ backTo: 'home' })}
    <main class="page centered">
      <div class="amount-panel">
        <h2>金額を入力</h2>
        <div class="amount-display">${amountDisplay()}</div>
        <p class="amount-hint">最低決済金額は$0.50です</p>
        <div class="keypad" aria-label="金額入力キーパッド">
          ${digits.map((digit) => `<button data-action="digit" data-value="${digit}">${digit}</button>`).join('')}
          <button data-action="backspace" aria-label="1文字削除">⌫</button>
          <button data-action="digit" data-value="0">0</button>
          <span></span>
        </div>
      </div>
    </main>
    <footer class="footer">
      <button class="primary-button" data-action="request-payment" ${amountInSmallestUnit() < MINIMUM_AMOUNT ? 'disabled' : ''}>
        決済をリクエスト
      </button>
    </footer>
  `;
}

function receiptPage() {
  return `
    ${headerMarkup()}
    <main class="page centered">
      <div class="payment-success">
        <div class="success-check" aria-hidden="true">✓</div>
        <h2 class="success-title">決済に成功しました</h2>
        <h2 class="receipt-amount">${amountDisplay()}</h2>
        <p class="success-message">レシートをどの方法で受け取りますか？</p>
      </div>
    </main>
    <footer class="footer receipt-actions">
      <button class="primary-button" data-action="email-receipt">メール</button>
      <button class="primary-button" disabled>SMS</button>
      <button class="primary-button" disabled>印刷</button>
      <button class="secondary-button" data-action="finish-payment">レシート不要</button>
    </footer>
  `;
}

function emailPage() {
  return `
    ${headerMarkup({ backTo: 'receipt' })}
    <main class="page centered">
      <form id="email-form" class="email-form" onsubmit="return false">
        <label for="email">メールアドレス</label>
        <input id="email" name="email" type="email" autocomplete="email" required>
        <button type="button" class="primary-button" data-action="send-email" disabled>送信</button>
      </form>
    </main>
  `;
}

function challengePromptMarkup() {
  return `
    <dialog id="challenge-prompt" class="dialog prompt-dialog">
      <h2>15秒チャレンジ</h2>
      <p class="dialog-subtitle">15秒ちょうどでタイマーを止めてください。</p>
      <p>挑戦しますか？</p>
      <div class="dialog-actions">
        <button data-action="skip-challenge">今はしない</button>
        <button data-action="accept-challenge">チャレンジ開始</button>
      </div>
    </dialog>
  `;
}

function challengeDialogMarkup() {
  return `
    <dialog id="challenge-dialog" class="dialog challenge-dialog">
      <div class="modal-shell">
        <header class="toolbar modal-title">15秒チャレンジ</header>
        <div id="challenge-content">${challengeMarkup({ running: false, elapsedMs: 0 })}</div>
      </div>
    </dialog>
  `;
}

function challengeMarkup({ running, elapsedMs, finished = false, success = false }) {
  const seconds = elapsedMs / 1000;
  const hideTimer = running && seconds > 10 && seconds < 15;

  if (finished && success) {
    return `
      <main class="page centered challenge-main">
        <div>
          <h2>おめでとうございます🎉</h2>
          <h3>完璧なタイミング！50%オフ！</h3>
        </div>
      </main>
      <footer class="modal-footer">
        <button data-action="finish-challenge" data-success="true">完了</button>
      </footer>
    `;
  }

  const result = finished
    ? `
      <div class="challenge-result">
        <strong>残念……${seconds.toFixed(2)}秒でした。</strong>
        <span>何度でも挑戦できます。</span>
      </div>
    `
    : '';

  return `
    <main class="page centered challenge-main">
      <div>
        <h2>15.00秒ちょうどで止めよう</h2>
        <div class="timer ${hideTimer ? 'timer-hidden' : ''}">
          ${hideTimer ? '???' : `${seconds.toFixed(2)} 秒`}
        </div>
        <button class="${running ? 'danger-button' : 'primary-button compact'}" data-action="${running ? 'stop-challenge' : 'start-challenge'}">
          ${running ? 'ストップ' : 'スタート'}
        </button>
      </div>
    </main>
    <footer class="modal-footer">
      ${result}
      <button data-action="finish-challenge" data-success="false">完了</button>
    </footer>
  `;
}

function errorDialogMarkup() {
  return `
    <dialog id="error-dialog" class="dialog prompt-dialog">
      <h2>決済エラー</h2>
      <p>${escapeHtml(state.error)}</p>
      <div class="dialog-actions">
        <button data-action="dismiss-error">閉じる</button>
      </div>
    </dialog>
  `;
}

function loadingMarkup(message) {
  return `
    <div class="loading-overlay" role="status" aria-live="polite">
      <div class="spinner"></div>
      <span>${message}</span>
    </div>
  `;
}

function escapeHtml(value) {
  const element = document.createElement('div');
  element.textContent = value;
  return element.innerHTML;
}
