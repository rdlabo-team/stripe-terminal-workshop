import { Capacitor } from '@capacitor/core'
import {
  DeviceType,
  NetworkStatus,
  StripeTerminal,
  TerminalConnectTypes,
  TerminalEventsEnum,
} from '@capacitor-community/stripe-terminal'

const API_BASE_URL =
  'https://j3x0ln9gj7.execute-api.ap-northeast-1.amazonaws.com/dev/'
const connectTypeByMode = {
  'tap-to-pay-simulated': TerminalConnectTypes.TapToPay,
  'internet-simulated': TerminalConnectTypes.Simulated,
  'internet-development': TerminalConnectTypes.Internet,
  'app-on-devices': TerminalConnectTypes.HandOff,
}

const locationIdByMode = {
  'tap-to-pay-simulated': 'tml_FOUOdQVIxvVdvN',
  'internet-simulated': 'tml_FOUOdQVIxvVdvN',
  'internet-development': 'tml_FOUOdQVIxvVdvN',
  'app-on-devices': 'tml_GLtRqww2teK7X0',
}

let connectedMode
let initializationPromise
let activityReporter = () => {}
let eventListenersInstalled = false

export async function initializeTerminal({ mode, report = () => {} }) {
  activityReporter = report
  if (!Capacitor.isNativePlatform() && mode !== 'internet-development') {
    await simulateInitialization(mode, report)
    return
  }
  if (connectedMode === mode) {
    report('リーダー接続済み', 'complete', 'system')
    return
  }
  if (initializationPromise) return initializationPromise

  initializationPromise = connectTerminal(mode, report)

  try {
    await initializationPromise
    connectedMode = mode
  } finally {
    initializationPromise = undefined
  }
}

export async function requestPayment({
  amount,
  currency,
  mode,
  report = () => {},
}) {
  if (!Capacitor.isNativePlatform() && mode !== 'internet-development') {
    await simulatePayment(report)
    return
  }

  await initializeTerminal({ mode, report })

  report('HttpClientPaymentIntent', 'pending', 'method')
  const response = await fetch(`${API_BASE_URL}connection/intent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ amount, currency }),
  })

  if (!response.ok) {
    throw new Error(`PaymentIntentの作成に失敗しました（${response.status}）`)
  }

  const { paymentIntent } = await response.json()
  if (!paymentIntent) {
    throw new Error('サーバーからPaymentIntentが返されませんでした')
  }
  report('HttpClientPaymentIntent', 'complete', 'method')

  report('collectPaymentMethod', 'pending', 'method')
  await StripeTerminal.collectPaymentMethod({ paymentIntent })
  report('collectPaymentMethod', 'complete', 'method')
  report('confirmPaymentIntent', 'pending', 'method')
  await StripeTerminal.confirmPaymentIntent()
  report('confirmPaymentIntent', 'complete', 'method')
  await StripeTerminal.disconnectReader()
  connectedMode = undefined
}

async function connectTerminal(mode, report) {
  const type = connectTypeByMode[mode]
  if (!type) throw new Error(`未対応のTerminal接続方式です: ${mode}`)

  if (connectedMode) {
    await StripeTerminal.disconnectReader()
    connectedMode = undefined
  }

  await ensureEventListeners(report)

  report('initialize', 'pending', 'method')
  await StripeTerminal.initialize({
    tokenProviderEndpoint: `${API_BASE_URL}connection/token`,
    isTest: mode !== 'internet-development',
  })
  report('initialize', 'complete', 'method')

  if (type === TerminalConnectTypes.HandOff) {
    await connectHandOffReader(type, locationIdByMode[mode], report)
    return
  }

  report('discoverReaders', 'pending', 'method')
  const { readers } = await StripeTerminal.discoverReaders({
    type,
    locationId: locationIdByMode[mode],
  })
  report('discoverReaders', 'complete', 'method')
  const reader = selectReader(readers, mode)
  report(
    `接続先: ${reader.label || reader.serialNumber}（${reader.deviceType}）`,
    'complete',
    'system',
  )

  report('connectReader', 'pending', 'method')
  await StripeTerminal.connectReader({ reader })
  report('connectReader', 'complete', 'method')
}

function selectReader(readers, mode) {
  if (mode !== 'internet-development') {
    const reader = readers[0]
    if (!reader) {
      throw new Error('Stripe Terminalリーダーが見つかりませんでした')
    }
    return reader
  }

  const supportedTypes = new Set([
    DeviceType.stripeS700,
    DeviceType.stripeS700DevKit,
  ])
  const reader = readers.find(
    (candidate) =>
      candidate.status === NetworkStatus.Online &&
      supportedTypes.has(candidate.deviceType),
  )

  if (!reader) {
    throw new Error(
      'オンラインのS700が見つかりません。当日割り当てられた端末の電源とネットワークを確認してください。',
    )
  }
  return reader
}

async function connectHandOffReader(type, locationId, report) {
  let listener

  try {
    report('discoverReaders', 'pending', 'method')
    await new Promise(async (resolve, reject) => {
      listener = await StripeTerminal.addListener(
        TerminalEventsEnum.DiscoveredReaders,
        async ({ readers }) => {
          const reader = readers[0]
          if (!reader) return

          try {
            report('discoverReaders', 'complete', 'method')
            report('connectReader', 'pending', 'method')
            await StripeTerminal.connectReader({ reader })
            report('connectReader', 'complete', 'method')
            resolve()
          } catch (error) {
            reject(error)
          }
        },
      )

      StripeTerminal.discoverReaders({
        type,
        locationId,
      }).catch(reject)
    })
  } finally {
    await listener?.remove()
  }
}

async function simulateInitialization(mode, report) {
  void mode
  await simulatedMethod('initialize', TerminalEventsEnum.Loaded, report)
  await simulatedMethod(
    'discoverReaders',
    TerminalEventsEnum.DiscoveredReaders,
    report,
  )
  await simulatedMethod(
    'connectReader',
    TerminalEventsEnum.ConnectedReader,
    report,
  )
}

async function simulatePayment(report) {
  await simulatedMethod('HttpClientPaymentIntent', null, report)
  await simulatedMethod(
    'collectPaymentMethod',
    TerminalEventsEnum.CollectedPaymentIntent,
    report,
    700,
  )
  await simulatedMethod(
    'confirmPaymentIntent',
    TerminalEventsEnum.ConfirmedPaymentIntent,
    report,
  )
  await new Promise((resolve) => setTimeout(resolve, 250))
  report(TerminalEventsEnum.DisconnectedReader, 'complete', 'event')
}

async function simulatedMethod(method, event, report, duration = 450) {
  report(method, 'pending', 'method')
  await new Promise((resolve) => setTimeout(resolve, duration))
  report(method, 'complete', 'method')
  if (event) report(event, 'complete', 'event')
}

async function ensureEventListeners(report) {
  activityReporter = report
  if (eventListenersInstalled) return

  const events = [
    TerminalEventsEnum.Loaded,
    TerminalEventsEnum.DiscoveredReaders,
    TerminalEventsEnum.ConnectedReader,
    TerminalEventsEnum.CollectedPaymentIntent,
    TerminalEventsEnum.ConfirmedPaymentIntent,
    TerminalEventsEnum.DisconnectedReader,
  ]

  for (const event of events) {
    await StripeTerminal.addListener(event, () => {
      activityReporter(event, 'complete', 'event')
      if (event === TerminalEventsEnum.DisconnectedReader) {
        connectedMode = undefined
      }
    })
  }
  eventListenersInstalled = true
}
