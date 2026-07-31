import {
  initializeTerminal,
  requestPayment,
} from './terminal-handlers.js'
import stripeLogo from './assets/stripe_logo.svg'

const routes = new Set(['home', 'amount', 'receipt', 'email'])

const state = {
  route: routeFromHash(),
  amountInput: '0',
  terminalMode: 'tap-to-pay-simulated',
  paymentPending: false,
  error: '',
  activities: [],
}

let root
let challengeInterval
let challengeStartTime = 0
let challengeElapsedMs = 0

export function startApp(element) {
  root = element
  root.addEventListener('click', onClick)
  root.addEventListener('input', onInput)
  window.addEventListener('hashchange', onHashChange)

  render()
}

function routeFromHash() {
  const route = window.location.hash.replace(/^#\/?/, '')
  return routes.has(route) ? route : 'home'
}

function onHashChange() {
  state.route = routeFromHash()
  state.error = ''
  if (state.route === 'home') state.amountInput = '0'
  render()
}

function navigate(route, { replace = false } = {}) {
  const nextHash = `#/${route}`
  if (replace) {
    history.replaceState(null, '', nextHash)
    onHashChange()
  } else if (window.location.hash === nextHash) {
    onHashChange()
  } else {
    window.location.hash = nextHash
  }
}

async function onClick(event) {
  const target = event.target.closest('[data-action]')
  if (!target || target.disabled) return

  const { action, value } = target.dataset

  if (action === 'new-payment') {
    state.activities = []
    reportActivity(
      `Mode: ${terminalModeLabel(state.terminalMode)}`,
      'complete',
      'system',
    )
    try {
      await initializeTerminal({
        mode: state.terminalMode,
        report: reportActivity,
      })
      navigate('amount')
    } catch (error) {
      showTerminalError(error)
    }
  } else if (action === 'back') {
    history.length > 1 ? history.back() : navigate(value || 'home')
  } else if (action === 'digit') {
    appendDigit(value)
  } else if (action === 'backspace') {
    state.amountInput =
      state.amountInput.length === 1 ? '0' : state.amountInput.slice(0, -1)
    render()
  } else if (action === 'request-payment') {
    openChallengePrompt()
  } else if (action === 'skip-challenge') {
    closeDialog('challenge-prompt')
    await completePayment()
  } else if (action === 'accept-challenge') {
    closeDialog('challenge-prompt')
    openChallenge()
  } else if (action === 'start-challenge') {
    startChallenge()
  } else if (action === 'stop-challenge') {
    stopChallenge()
  } else if (action === 'finish-challenge') {
    const success = target.dataset.success === 'true'
    if (success) {
      state.amountInput = String(
        Math.floor(Number.parseInt(state.amountInput, 10) / 2),
      )
    }
    clearChallengeTimer()
    closeDialog('challenge-dialog')
    await completePayment()
  } else if (action === 'email-receipt') {
    navigate('email')
  } else if (action === 'finish-payment') {
    navigate('home', { replace: true })
  } else if (action === 'send-email') {
    const form = root.querySelector('#email-form')
    if (form.reportValidity()) navigate('home', { replace: true })
  } else if (action === 'dismiss-error') {
    state.error = ''
    render()
  }
}

function onInput(event) {
  if (event.target.name === 'terminal-mode') {
    state.terminalMode = event.target.value
    return
  }

  if (event.target.id !== 'email') return
  const sendButton = root.querySelector('[data-action="send-email"]')
  sendButton.disabled = !event.target.validity.valid
}

function appendDigit(digit) {
  if (!/^\d$/.test(digit)) return
  if (state.amountInput === '0') {
    state.amountInput = digit === '0' ? '0' : digit
  } else if (state.amountInput.length < 9) {
    state.amountInput += digit
  }
  render()
}

function amountInCents() {
  return Number.parseInt(state.amountInput, 10) || 0
}

function amountDisplay() {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amountInCents() / 100)
}

function openChallengePrompt() {
  root.querySelector('#challenge-prompt').showModal()
}

function openChallenge() {
  resetChallengeView()
  root.querySelector('#challenge-dialog').showModal()
}

function closeDialog(id) {
  root.querySelector(`#${id}`)?.close()
}

function resetChallengeView() {
  clearChallengeTimer()
  challengeElapsedMs = 0
  root.querySelector('#challenge-content').innerHTML = challengeMarkup({
    running: false,
    elapsedMs: 0,
  })
}

function startChallenge() {
  clearChallengeTimer()
  challengeStartTime = performance.now()
  updateChallenge(true)
  challengeInterval = window.setInterval(updateChallengeTimer, 50)
}

function stopChallenge() {
  if (!challengeInterval) return
  challengeElapsedMs = performance.now() - challengeStartTime
  clearChallengeTimer()
  const success = Math.abs(challengeElapsedMs - 15000) <= 100
  root.querySelector('#challenge-content').innerHTML = challengeMarkup({
    running: false,
    elapsedMs: challengeElapsedMs,
    finished: true,
    success,
  })
}

function updateChallenge(running) {
  challengeElapsedMs = performance.now() - challengeStartTime
  root.querySelector('#challenge-content').innerHTML = challengeMarkup({
    running,
    elapsedMs: challengeElapsedMs,
  })
}

function updateChallengeTimer() {
  challengeElapsedMs = performance.now() - challengeStartTime
  const timer = root.querySelector('#challenge-content .timer')
  if (!timer) return

  const seconds = challengeElapsedMs / 1000
  const hidden = seconds > 10 && seconds < 15
  timer.classList.toggle('timer-hidden', hidden)
  timer.textContent = hidden ? '???' : `${seconds.toFixed(2)} sec`
}

function clearChallengeTimer() {
  if (challengeInterval) window.clearInterval(challengeInterval)
  challengeInterval = undefined
}

async function completePayment() {
  if (state.paymentPending) return
  state.paymentPending = true
  render()

  try {
    await requestPayment({
      amount: amountInCents(),
      currency: 'USD',
      mode: state.terminalMode,
      report: reportActivity,
    })
    state.paymentPending = false
    navigate('receipt', { replace: true })
  } catch (error) {
    state.paymentPending = false
    showTerminalError(error)
  }
}

function showTerminalError(error) {
  reportActivity('Terminal error', 'error')
  state.error =
    error instanceof Error ? error.message : 'Stripe Terminalでエラーが発生しました。'
  render()
}

function render() {
  clearChallengeTimer()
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
    ${state.paymentPending ? loadingMarkup() : ''}
  `

  const errorDialog = root.querySelector('#error-dialog')
  if (errorDialog) errorDialog.showModal()
}

function reportActivity(label, status = 'complete', type = 'system') {
  const pending = [...state.activities]
    .reverse()
    .find((activity) => activity.label === label && activity.status === 'pending')

  if (pending && status !== 'pending') {
    pending.status = status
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
    })
  }

  const panel = root?.querySelector('.activity-panel')
  if (panel) {
    panel.outerHTML = activityPanelMarkup()
    const list = root.querySelector('.activity-list')
    if (list) list.scrollTop = list.scrollHeight
  }
}

function activityPanelMarkup() {
  return `
    <aside class="activity-panel" aria-label="Terminal activity">
      <div class="activity-header">
        <div>
          <span class="activity-eyebrow">WORKSHOP CONSOLE</span>
          <h2>Terminal Activity</h2>
        </div>
        <span class="activity-live"><i></i> LIVE</span>
      </div>
      <div class="activity-mode">${terminalModeLabel(state.terminalMode)}</div>
      ${
        state.activities.length
          ? `<ol class="activity-list">
              ${state.activities.map(activityItemMarkup).join('')}
            </ol>`
          : `<div class="activity-empty">
              <span>◎</span>
              <p>Choose a reader and start a payment to inspect the Terminal flow.</p>
            </div>`
      }
    </aside>
  `
}

function activityItemMarkup(activity) {
  const icon =
    activity.status === 'pending'
      ? '<span class="activity-spinner"></span>'
      : activity.status === 'error'
        ? '!'
        : '✓'

  return `
    <li class="activity-item activity-item--${activity.status}">
      <span class="activity-icon">${icon}</span>
      <div>
        <strong>${escapeHtml(activity.label)}</strong>
        <span class="activity-meta">
          <b>${activity.type}</b>
          <time>${activity.time}</time>
        </span>
      </div>
    </li>
  `
}

function terminalModeLabel(mode) {
  return (
    {
      'tap-to-pay-simulated': 'Tap to Pay · Simulated',
      'internet-simulated': 'Internet · Simulated',
      'internet-development': 'Internet · Development',
      'app-on-devices': 'App on Devices',
    }[mode] || mode
  )
}

function pageMarkup() {
  if (state.route === 'amount') return amountPage()
  if (state.route === 'receipt') return receiptPage()
  if (state.route === 'email') return emailPage()
  return homePage()
}

function headerMarkup({ backTo, settings = false } = {}) {
  return `
    <header class="toolbar">
      ${
        backTo
          ? `<button class="icon-button" data-action="back" data-value="${backTo}" aria-label="Go back">‹</button>`
          : settings
            ? `<a class="icon-button settings" href="stripe://settings/" aria-label="Open settings">⚙</a>`
            : ''
      }
    </header>
  `
}

function homePage() {
  const terminalModes = [
    ['tap-to-pay-simulated', 'Tap to Pay (Simulated)'],
    ['internet-simulated', 'Internet (Simulated)'],
    ['internet-development', 'Internet (Development)'],
    ['app-on-devices', 'App on Devices'],
  ]

  return `
    ${headerMarkup({ settings: true })}
    <main class="page home-page">
      <div class="home-heading">
        <h1 class="stripe-wordmark">
          <img src="${stripeLogo}" alt="Stripe">
        </h1>
        <p class="muted">Terminal sample app</p>
      </div>
      <fieldset class="terminal-mode-picker">
        <legend>Choose a reader</legend>
        ${terminalModes
          .map(
            ([value, label]) => `
              <label class="radio-option">
                <input
                  type="radio"
                  name="terminal-mode"
                  value="${value}"
                  ${state.terminalMode === value ? 'checked' : ''}
                >
                <span>${label}</span>
              </label>
            `,
          )
          .join('')}
      </fieldset>
    </main>
    <footer class="footer">
      <button class="primary-button" data-action="new-payment">New payment</button>
    </footer>
  `
}

function amountPage() {
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  return `
    ${headerMarkup({ backTo: 'home' })}
    <main class="page centered">
      <div class="amount-panel">
        <h2>Enter amount</h2>
        <div class="amount-display">${amountDisplay()}</div>
        <div class="keypad" aria-label="Amount keypad">
          ${digits.map((digit) => `<button data-action="digit" data-value="${digit}">${digit}</button>`).join('')}
          <button data-action="backspace" aria-label="Backspace">⌫</button>
          <button data-action="digit" data-value="0">0</button>
          <span></span>
        </div>
      </div>
    </main>
    <footer class="footer">
      <button class="primary-button" data-action="request-payment" ${amountInCents() <= 0 ? 'disabled' : ''}>
        Request payment
      </button>
    </footer>
  `
}

function receiptPage() {
  return `
    ${headerMarkup()}
    <main class="page centered">
      <div>
        <h2 class="receipt-amount">${amountDisplay()}</h2>
        <p>How would you like to receive a receipt?</p>
      </div>
    </main>
    <footer class="footer receipt-actions">
      <button class="primary-button" data-action="email-receipt">Email</button>
      <button class="primary-button" disabled>SMS</button>
      <button class="primary-button" disabled>Print</button>
      <button class="secondary-button" data-action="finish-payment">No receipt</button>
    </footer>
  `
}

function emailPage() {
  return `
    ${headerMarkup({ backTo: 'receipt' })}
    <main class="page centered">
      <form id="email-form" class="email-form" onsubmit="return false">
        <label for="email">email</label>
        <input id="email" name="email" type="email" autocomplete="email" required>
        <button type="button" class="primary-button" data-action="send-email" disabled>Send</button>
      </form>
    </main>
  `
}

function challengePromptMarkup() {
  return `
    <dialog id="challenge-prompt" class="dialog prompt-dialog">
      <h2>15-Second Challenge</h2>
      <p class="dialog-subtitle">Stop the timer at exactly 15 seconds.</p>
      <p>Think you can do it?</p>
      <div class="dialog-actions">
        <button data-action="skip-challenge">Not now</button>
        <button data-action="accept-challenge">Start challenge</button>
      </div>
    </dialog>
  `
}

function challengeDialogMarkup() {
  return `
    <dialog id="challenge-dialog" class="dialog challenge-dialog">
      <div class="modal-shell">
        <header class="toolbar modal-title">15-sec Challenge</header>
        <div id="challenge-content">${challengeMarkup({ running: false, elapsedMs: 0 })}</div>
      </div>
    </dialog>
  `
}

function challengeMarkup({ running, elapsedMs, finished = false, success = false }) {
  const seconds = elapsedMs / 1000
  const hideTimer = running && seconds > 10 && seconds < 15

  if (finished && success) {
    return `
      <main class="page centered challenge-main">
        <div>
          <h2>Congratulations🎉</h2>
          <h3>Perfect timing. 50% off!</h3>
        </div>
      </main>
      <footer class="modal-footer">
        <button data-action="finish-challenge" data-success="true">Finish</button>
      </footer>
    `
  }

  const result = finished
    ? `
      <div class="challenge-result">
        <strong>Too bad... it was ${seconds.toFixed(2)} seconds.</strong>
        <span>You can try as many times as you like.</span>
      </div>
    `
    : ''

  return `
    <main class="page centered challenge-main">
      <div>
        <h2>Stop at exactly 15.00s</h2>
        <div class="timer ${hideTimer ? 'timer-hidden' : ''}">
          ${hideTimer ? '???' : `${seconds.toFixed(2)} sec`}
        </div>
        <button class="${running ? 'danger-button' : 'primary-button compact'}" data-action="${running ? 'stop-challenge' : 'start-challenge'}">
          ${running ? 'STOP' : 'START'}
        </button>
      </div>
    </main>
    <footer class="modal-footer">
      ${result}
      <button data-action="finish-challenge" data-success="false">Finish</button>
    </footer>
  `
}

function errorDialogMarkup() {
  return `
    <dialog id="error-dialog" class="dialog prompt-dialog">
      <h2>Payment error</h2>
      <p>${escapeHtml(state.error)}</p>
      <div class="dialog-actions">
        <button data-action="dismiss-error">OK</button>
      </div>
    </dialog>
  `
}

function loadingMarkup() {
  return `
    <div class="loading-overlay" role="status" aria-live="polite">
      <div class="spinner"></div>
      <span>Processing payment...</span>
    </div>
  `
}

function escapeHtml(value) {
  const element = document.createElement('div')
  element.textContent = value
  return element.innerHTML
}
