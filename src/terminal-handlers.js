import { Capacitor } from '@capacitor/core';
// TODO 1: プラグインをインストールしたら、importと接続方式表のコメントアウトを解除します。
// import {
//   DeviceType,
//   NetworkStatus,
//   StripeTerminal,
//   TerminalConnectTypes,
//   TerminalEventsEnum,
// } from '@capacitor-community/stripe-terminal';
import { API_BASE_URL, LOCATION_ID_BY_MODE } from './config.js';

// const connectTypeByMode = {
//   'tap-to-pay-simulated': TerminalConnectTypes.TapToPay,
//   'tap-to-pay-development': TerminalConnectTypes.TapToPay,
//   'internet-simulated': TerminalConnectTypes.Simulated,
//   'internet-development': TerminalConnectTypes.Internet,
//   'app-on-devices': TerminalConnectTypes.HandOff,
// };

let connectedMode;
let initializedForTestMode;
let reportActivityToScreen = () => {};
let eventListenersInstalled = false;

export async function initializeTerminal({ mode, report = () => {} }) {
  if (!Capacitor.isNativePlatform() && mode === 'tap-to-pay-development') {
    throw new Error('Tap to Pay実機はiOSまたはAndroidのネイティブアプリで実行してください。');
  }

  if (connectedMode === mode) {
    report('リーダー接続済み', 'complete', 'system');
    return;
  }

  if (usesBrowserSimulation(mode)) {
    await simulateInitialization(report);
    connectedMode = mode;
    return;
  }

  await connectTerminal(mode, report);
  connectedMode = mode;
}

export async function requestPayment({ amount, currency, mode, report = () => {} }) {
  await initializeTerminal({ mode, report });

  if (usesBrowserSimulation(mode)) {
    await simulatePayment(report);
    connectedMode = undefined;
    return;
  }

  report('HttpClientPaymentIntent', 'pending', 'method');
  const response = await fetch(`${API_BASE_URL}connection/intent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ amount, currency }),
  });

  if (!response.ok) {
    throw new Error(`PaymentIntentの作成に失敗しました（${response.status}）`);
  }

  const { paymentIntent } = await response.json();
  report('HttpClientPaymentIntent', 'complete', 'method');

  report('collectPaymentMethod', 'pending', 'method');
  // TODO 5: 次の3行のコメントアウトを解除します。
  // await runPaymentOperation(mode, TerminalEventsEnum.CollectedPaymentIntent, () =>
  //   StripeTerminal.collectPaymentMethod({ paymentIntent }),
  // );
  throw new Error(
    'src/terminal-handlers.jsを開いて、StripeTerminal.collectPaymentMethod()のコメントアウトを解除してください。',
  );
  report('collectPaymentMethod', 'complete', 'method');
  report('confirmPaymentIntent', 'pending', 'method');
  // TODO 6: 次の3行のコメントアウトを解除します。
  // await runPaymentOperation(mode, TerminalEventsEnum.ConfirmedPaymentIntent, () =>
  //   StripeTerminal.confirmPaymentIntent(),
  // );
  throw new Error(
    'src/terminal-handlers.jsを開いて、StripeTerminal.confirmPaymentIntent()のコメントアウトを解除してください。',
  );
  report('confirmPaymentIntent', 'complete', 'method');
  await StripeTerminal.disconnectReader();
  connectedMode = undefined;
}

async function runPaymentOperation(mode, completionEvent, operation) {
  if (mode !== 'internet-development') {
    await operation();
    return;
  }

  let resolveEvent;
  const eventReceived = new Promise((resolve) => {
    resolveEvent = resolve;
  });
  const listener = await StripeTerminal.addListener(completionEvent, resolveEvent);

  try {
    await Promise.all([operation(), eventReceived]);
  } finally {
    await listener.remove();
  }
}

async function connectTerminal(mode, report) {
  const type =
    mode === 'internet-simulated' && !Capacitor.isNativePlatform()
      ? TerminalConnectTypes.Internet
      : connectTypeByMode[mode];
  const isTest = !['internet-development', 'app-on-devices'].includes(mode);
  if (!type) {
    throw new Error(`未対応のTerminal接続方式です: ${mode}`);
  }

  if (connectedMode) {
    await StripeTerminal.disconnectReader();
    connectedMode = undefined;
  }

  await ensureEventListeners(report);

  if (initializedForTestMode === undefined) {
    report('initialize', 'pending', 'method');
    // TODO 2: 次の4行のコメントアウトを解除します。
    // await StripeTerminal.initialize({
    //   tokenProviderEndpoint: `${API_BASE_URL}connection/token`,
    //   isTest,
    // });
    throw new Error(
      'src/terminal-handlers.jsを開いて、StripeTerminal.initialize()のコメントアウトを解除してください。',
    );
    initializedForTestMode = isTest;
    report('initialize', 'complete', 'method');
  } else if (initializedForTestMode !== isTest) {
    throw new Error('テスト環境と開発環境を切り替える場合は、アプリを再起動してください。');
  }

  report('discoverReaders', 'pending', 'method');
  const readers = await discoverReadersOnce(type, LOCATION_ID_BY_MODE[mode]);
  report('discoverReaders', 'complete', 'method');
  const reader = selectReader(readers, mode);
  report(`接続先: ${reader.label || reader.serialNumber}（${reader.deviceType}）`, 'complete', 'system');

  report('connectReader', 'pending', 'method');
  // TODO 4: 次の5行のコメントアウトを解除します。
  // await StripeTerminal.connectReader({
  //   reader,
  //   type,
  //   locationId: LOCATION_ID_BY_MODE[mode],
  // });
  throw new Error(
    'src/terminal-handlers.jsを開いて、StripeTerminal.connectReader()のコメントアウトを解除してください。',
  );
  report('connectReader', 'complete', 'method');
}

async function discoverReadersOnce(type, locationId) {
  // TODO 3: Reader一覧は戻り値ではなくDiscoveredReadersイベントから受け取ります。
  // let resolveReaders;
  // let rejectDiscovery;
  // const readersFound = new Promise((resolve, reject) => {
  //   resolveReaders = resolve;
  //   rejectDiscovery = reject;
  // });
  // const listener = await StripeTerminal.addListener(TerminalEventsEnum.DiscoveredReaders, ({ readers }) =>
  //   resolveReaders(readers || []),
  // );
  //
  // try {
  //   Promise.resolve(StripeTerminal.discoverReaders({ type, locationId })).catch(rejectDiscovery);
  //   return await readersFound;
  // } finally {
  //   await listener.remove();
  // }
  void type;
  void locationId;
  throw new Error('src/terminal-handlers.jsを開いて、discoverReadersOnce()のコメントアウトを解除してください。');
}

function selectReader(readers, mode) {
  if (mode !== 'internet-development') {
    const reader = readers[0];
    if (!reader) {
      throw new Error('Stripe Terminalリーダーが見つかりませんでした');
    }
    return reader;
  }

  const supportedTypes = new Set([DeviceType.stripeS700, DeviceType.stripeS700DevKit]);
  const reader = readers.find(
    (candidate) => candidate.status === NetworkStatus.Online && supportedTypes.has(candidate.deviceType),
  );

  if (!reader) {
    throw new Error('オンラインのS700が見つかりません。当日割り当てられた端末の電源とネットワークを確認してください。');
  }
  return reader;
}

function usesBrowserSimulation(mode) {
  return !Capacitor.isNativePlatform() && !['internet-simulated', 'internet-development'].includes(mode);
}

async function simulateInitialization(report) {
  await simulatedMethod('initialize', TerminalEventsEnum.Loaded, report);
  await simulatedMethod('discoverReaders', TerminalEventsEnum.DiscoveredReaders, report);
  await simulatedMethod('connectReader', TerminalEventsEnum.ConnectedReader, report);
}

async function simulatePayment(report) {
  await simulatedMethod('HttpClientPaymentIntent', null, report);
  await simulatedMethod('collectPaymentMethod', TerminalEventsEnum.CollectedPaymentIntent, report, 700);
  await simulatedMethod('confirmPaymentIntent', TerminalEventsEnum.ConfirmedPaymentIntent, report);
  await new Promise((resolve) => setTimeout(resolve, 250));
  report(TerminalEventsEnum.DisconnectedReader, 'complete', 'event');
}

async function simulatedMethod(method, event, report, duration = 450) {
  report(method, 'pending', 'method');
  await new Promise((resolve) => setTimeout(resolve, duration));
  report(method, 'complete', 'method');
  if (event) {
    report(event, 'complete', 'event');
  }
}

async function ensureEventListeners(report) {
  reportActivityToScreen = report;
  if (eventListenersInstalled) {
    return;
  }

  const events = [
    TerminalEventsEnum.Loaded,
    TerminalEventsEnum.DiscoveredReaders,
    TerminalEventsEnum.ConnectedReader,
    TerminalEventsEnum.CollectedPaymentIntent,
    TerminalEventsEnum.ConfirmedPaymentIntent,
    TerminalEventsEnum.DisconnectedReader,
  ];

  for (const event of events) {
    await StripeTerminal.addListener(event, () => {
      reportActivityToScreen(event, 'complete', 'event');
      if (event === TerminalEventsEnum.DisconnectedReader) {
        connectedMode = undefined;
      }
    });
  }
  eventListenersInstalled = true;
}
