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

export async function initializeTerminal({ mode }) {
  if (!Capacitor.isNativePlatform()) return
  if (connectedMode === mode) return
  if (initializationPromise) return initializationPromise

  initializationPromise = connectTerminal(mode)

  try {
    await initializationPromise
    connectedMode = mode
  } finally {
    initializationPromise = undefined
  }
}

export async function requestPayment({ amount, currency, mode }) {
  if (!Capacitor.isNativePlatform()) return

  await initializeTerminal({ mode })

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

  await StripeTerminal.collectPaymentMethod({ paymentIntent })
  await StripeTerminal.confirmPaymentIntent()
}

async function connectTerminal(mode) {
  const type = connectTypeByMode[mode]
  if (!type) throw new Error(`Unsupported Terminal mode: ${mode}`)

  if (connectedMode) {
    await StripeTerminal.disconnectReader()
    connectedMode = undefined
  }

  await StripeTerminal.initialize({
    tokenProviderEndpoint: `${API_BASE_URL}connection/token`,
    isTest: mode !== 'internet-development',
  })

  if (type === TerminalConnectTypes.HandOff) {
    await connectHandOffReader(type, locationIdByMode[mode])
    return
  }

  const { readers } = await StripeTerminal.discoverReaders({
    type,
    locationId: locationIdByMode[mode],
  })
  const reader = readers[0]
  if (!reader) throw new Error('No Stripe Terminal reader was found')

  await StripeTerminal.connectReader({ reader })
}

async function connectHandOffReader(type, locationId) {
  let listener

  try {
    await new Promise(async (resolve, reject) => {
      listener = await StripeTerminal.addListener(
        TerminalEventsEnum.DiscoveredReaders,
        async ({ readers }) => {
          const reader = readers[0]
          if (!reader) return

          try {
            await StripeTerminal.connectReader({ reader })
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
