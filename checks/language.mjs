import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const archives = []
const server = await preview({
  base: '/worklog/', preview: { host: '127.0.0.1' },
  plugins: [{
    name: 'observe-offline-install',
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url.endsWith('.bin')) archives.push(request.url.split('/').pop().slice(0, 5))
        next()
      })
    }
  }]
})
const browser = await chromium.launch()
try {
  const context = await browser.newContext({ locale: 'pl-PL', timezoneId: 'Europe/Warsaw' })
  const page = await context.newPage()
  await page.clock.setFixedTime(new Date('2026-12-30T12:00:00+01:00'))
  await context.route('https://**/*', route => {
    const url = new URL(route.request().url())
    if (url.hostname === 'geocoding-api.open-meteo.com') {
      const name = url.searchParams.get('language') === 'pl' ? 'Warszawa' : 'Warsaw'
      return route.fulfill({ json: { results: [{ name, country_code: 'PL', latitude: 52, longitude: 21 }] } })
    }
    if (url.hostname !== 'api.atlassian.com') return route.abort()
    return route.fulfill({ json: url.pathname.endsWith('/myself')
      ? { accountId: 'demo', displayName: 'Test' } : { issues: [], isLast: true } })
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('html[lang=pl] #setup')
  // The service worker has its own clock, independent of the page's fixed test date.
  const month = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', month: '2-digit' }).format()
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  assert.deepEqual(archives.slice(0, 2).sort(), [`en-${month}`, `pl-${month}`])
  assert.equal(new Set(archives).size, 24)
  for (const [name, value] of Object.entries({
    address: 'demo@example.org', token: 'demo', password: 'Demo-password-1', repeat: 'Demo-password-1'
  })) await page.fill(`#setup [name=${name}]`, value)
  await page.selectOption('#setup select', 'B2B')
  await page.fill('#setup [name=base]', '12345,67')
  await page.click('#setup button.primary')

  async function switchTo(code) {
    await page.keyboard.press('Control+k')
    await page.fill('#commands-modal input', 'jezyk')
    await page.locator('#commands-modal [cmdk-item]').first().click()
    await page.waitForSelector(`html[lang=${code}]`)
    await page.waitForSelector('#commands-modal', { state: 'detached' })
  }

  await page.click('#prev')
  await page.click('.day[data-date="2026-11-04"]')
  await page.click('#details [data-edit]')
  await page.fill('[name=note]', 'Unsaved note')
  await switchTo('en')
  await page.waitForSelector('[name=note]:focus')
  assert.equal(await page.inputValue('[name=note]'), 'Unsaved note')
  await page.click('#close')
  assert.equal(await page.getAttribute('#details [data-edit]', 'data-edit'), '2026-11-04')

  await page.click('#bell')
  await page.waitForSelector('.inboxItem')
  const unread = () => page.locator('.inboxItem').evaluateAll(items => items.map(item => item.dataset.unread))
  const state = await unread()
  const english = await page.innerText('.inboxItem')
  await switchTo('pl')
  assert.deepEqual(await unread(), state)
  assert.notEqual(await page.innerText('.inboxItem'), english)
  await switchTo('en')
  assert.equal(await page.innerText('.inboxItem'), english)
  await page.click('#close')

  await page.click('#settings')
  await page.click('#tab-Day-card')
  await page.fill('[name=city]', 'Wars')
  await page.press('[name=city]', 'Enter')
  await page.waitForSelector('.cityResult:has-text("Warsaw")')
  await switchTo('pl')
  await page.waitForSelector('.cityResult:has-text("Warszawa")')
  assert.equal(await page.inputValue('[name=city]'), 'Wars')

  // A stale name-only draft must not undo the contract just saved in another tab.
  await page.click('#tab-Profile')
  await page.fill('#preferences [name=name]', 'New name')
  await page.waitForSelector('.simulate', { state: 'attached' })
  const second = await context.newPage()
  await second.goto(server.resolvedUrls.local[0])
  await second.fill('#unlock [name=password]', 'Demo-password-1')
  await second.click('#unlock button.primary')
  await second.click('#settings')
  await second.click('#tab-Invoicing')
  await second.selectOption('#preferences [name=type]', 'UoP')
  await second.click('#preferences button.primary')
  await page.waitForSelector('.simulate', { state: 'detached' })
  await page.click('#preferences button.primary')
  await page.waitForSelector('#preferences', { state: 'detached' })
  await page.click('#settings')
  assert.equal(await page.inputValue('#preferences [name=name]'), 'New name')
  await page.click('#tab-Invoicing')
  assert.equal(await page.inputValue('#preferences [name=type]'), 'UoP')
} finally {
  await browser.close()
  await server.close()
}
