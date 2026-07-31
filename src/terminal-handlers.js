import { Capacitor } from '@capacitor/core'
import {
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

export async function initializeTerminal({ mode, report = () => {} }) {
  if (!Capacitor.isNativePlatform()) {
    await simulateInitialization(mode, report)
    return
  }
  if (connectedMode === mode) {
    report('Reader already connected')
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
  if (!Capacitor.isNativePlatform()) {
    await simulatePayment(report)
    return
  }

  await initializeTerminal({ mode, report })

  report('Creating PaymentIntent', 'pending')
  const response = await fetch(`${API_BASE_URL}connection/intent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ amount, currency }),
  })

  if (!response.ok) {
    throw new Error(`PaymentIntent creation failed (${response.status})`)
  }

  const { paymentIntent } = await response.json()
  if (!paymentIntent) {
    throw new Error('PaymentIntent was not returned by the server')
  }
  report('Creating PaymentIntent', 'complete')

  report('Collecting payment method', 'pending')
  await StripeTerminal.collectPaymentMethod({ paymentIntent })
  report('Collecting payment method', 'complete')
  report('Confirming PaymentIntent', 'pending')
  await StripeTerminal.confirmPaymentIntent()
  report('Confirming PaymentIntent', 'complete')
}

async function connectTerminal(mode, report) {
  const type = connectTypeByMode[mode]
  if (!type) throw new Error(`Unsupported Terminal mode: ${mode}`)

  if (connectedMode) {
    await StripeTerminal.disconnectReader()
    connectedMode = undefined
  }

  report('Initializing Terminal SDK', 'pending')
  await StripeTerminal.initialize({
    tokenProviderEndpoint: `${API_BASE_URL}connection/token`,
    isTest: mode !== 'internet-development',
  })
  report('Initializing Terminal SDK', 'complete')

  if (type === TerminalConnectTypes.HandOff) {
    await connectHandOffReader(type, locationIdByMode[mode], report)
    return
  }

  report('Discovering readers', 'pending')
  const { readers } = await StripeTerminal.discoverReaders({
    type,
    locationId: locationIdByMode[mode],
  })
  report('Discovering readers', 'complete')
  const reader = readers[0]
  if (!reader) throw new Error('No Stripe Terminal reader was found')
  report(`Reader found: ${reader.label || reader.serialNumber || reader.deviceType}`)

  report('Connecting reader', 'pending')
  await StripeTerminal.connectReader({ reader })
  report('Connecting reader', 'complete')
}

async function connectHandOffReader(type, locationId, report) {
  let listener

  try {
    report('Discovering App on Devices', 'pending')
    await new Promise(async (resolve, reject) => {
      listener = await StripeTerminal.addListener(
        TerminalEventsEnum.DiscoveredReaders,
        async ({ readers }) => {
          const reader = readers[0]
          if (!reader) return

          try {
            report('Discovering App on Devices', 'complete')
            report(`Reader found: ${reader.label || reader.serialNumber || reader.deviceType}`)
            report('Connecting reader', 'pending')
            await StripeTerminal.connectReader({ reader })
            report('Connecting reader', 'complete')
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
  await simulatedStep('Initializing Terminal SDK', report)
  await simulatedStep('Discovering readers', report)
  const readerName =
    mode === 'tap-to-pay-simulated'
      ? 'Simulated Tap to Pay'
      : mode === 'app-on-devices'
        ? 'Simulated DevKit'
        : 'Simulated Internet reader'
  report(`Reader found: ${readerName}`)
  await simulatedStep('Connecting reader', report)
}

async function simulatePayment(report) {
  await simulatedStep('Creating PaymentIntent', report)
  await simulatedStep('Collecting payment method', report, 700)
  await simulatedStep('Confirming PaymentIntent', report)
}

async function simulatedStep(label, report, duration = 450) {
  report(label, 'pending')
  await new Promise((resolve) => setTimeout(resolve, duration))
  report(label, 'complete')
}
