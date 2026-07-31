// @vitest-environment jsdom

import { beforeAll, expect, test, vi } from 'vitest'

const terminal = vi.hoisted(() => ({
  initializeTerminal: vi.fn(async () => {}),
  requestPayment: vi.fn(async () => {}),
}))

vi.mock('./terminal-handlers.js', () => terminal)

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function close() {
    this.open = false
  }
})

test('selected mode completes the payment flow and the timer can be stopped', async () => {
  window.location.hash = ''
  document.body.innerHTML = '<div id="app"></div>'

  const { startApp } = await import('./app.js')
  startApp(document.querySelector('#app'))

  const mode = document.querySelector(
    'input[value="app-on-devices"]',
  )
  mode.checked = true
  mode.dispatchEvent(new Event('input', { bubbles: true }))

  click('[data-action="new-payment"]')
  await vi.waitFor(() => {
    expect(document.body.textContent).toContain('金額を入力')
  })
  expect(terminal.initializeTerminal).toHaveBeenCalledWith(
    expect.objectContaining({
      mode: 'app-on-devices',
      report: expect.any(Function),
    }),
  )

  click('[data-action="digit"][data-value="5"]')
  click('[data-action="digit"][data-value="0"]')
  expect(document.body.textContent).toContain('￥50')

  click('[data-action="request-payment"]')
  expect(document.querySelector('#challenge-prompt').open).toBe(true)

  click('[data-action="accept-challenge"]')
  expect(document.querySelector('#challenge-dialog').open).toBe(true)

  click('[data-action="start-challenge"]')
  expect(document.body.textContent).toContain('ストップ')

  click('[data-action="stop-challenge"]')
  expect(document.body.textContent).toContain('残念')

  click('[data-action="finish-challenge"]')
  await vi.waitFor(() => {
    expect(document.body.textContent).toContain(
      'レシートをどの方法で受け取りますか？',
    )
  })
  expect(terminal.requestPayment).toHaveBeenCalledWith(
    expect.objectContaining({
      amount: 50,
      currency: 'jpy',
      mode: 'app-on-devices',
      report: expect.any(Function),
    }),
  )

  click('[data-action="finish-payment"]')
  expect(document.body.textContent).toContain('Terminal サンプルアプリ')
})

function click(selector) {
  const element = document.querySelector(selector)
  expect(element, `Missing element: ${selector}`).not.toBeNull()
  element.click()
}
