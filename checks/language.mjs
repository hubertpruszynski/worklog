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
        if (request.url.startsWith('/worklog/?status=')) {
          response.writeHead(Number(request.url.split('=')[1]))
          return response.end('Unavailable')
        }
        next()
      })
    }
  }]
})
const browser = await chromium.launch()
try {
  const context = await browser.newContext({
    locale: 'pl-PL', timezoneId: 'Europe/Warsaw', permissions: ['clipboard-read', 'clipboard-write']
  })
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
  const retry = await context.newPage()
  assert.ok(await page.evaluate(async () => {
    const scanner = /\/assets\/qr-scanner-.*\.js$/
    const cache = await caches.open((await caches.keys()).find(key => key.startsWith('co3-worklog:')))
    return (await cache.keys()).some(request => scanner.test(request.url)) &&
      !performance.getEntriesByType('resource').some(resource => scanner.test(resource.name))
  }), 'The QR decoder should be available offline without being loaded by the login page')
  const home = server.resolvedUrls.local[0]
  assert.equal((await retry.goto(`${home}?status=503`)).status(), 200)
  await retry.waitForSelector('#setup')
  assert.equal((await retry.goto(`${home}?status=403`)).status(), 403)
  await retry.close()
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

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.locator('#syncState .syncTime').click()
  await page.locator('[data-slot=popover-content]').filter({ hasText: 'Europe/Warsaw' }).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('#syncState .syncTime:focus').waitFor()
  await page.focus('#settings')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('p')
  assert.ok(await page.locator('#settings:focus').count())
  assert.equal(await page.locator('#planner-modal').count(), 0)
  const firstDay = page.locator('#days button.day[data-date="2026-12-01"]')
  async function quickAction(action) {
    await page.keyboard.press('Control+k')
    await page.click(`[cmdk-item][data-value="shell.${action}"]`)
  }
  async function checkMark(date) {
    assert.equal(await page.getAttribute('#details [data-edit]', 'data-edit'), date)
    const buttons = page.locator('dialog[data-view=mark] .datePicker button')
    await buttons.first().waitFor()
    assert.deepEqual(await buttons.evaluateAll(items => items.map(button => button.getAttribute('aria-description'))), [date, date])
    await page.keyboard.press('Escape')
    await page.waitForSelector('dialog[data-view=mark]', { state: 'detached' })
  }
  await page.click('#mark')
  await checkMark('2026-12-01')
  await quickAction('mark')
  await checkMark('2026-12-01')
  // Match WebKit: clicking a button need not give it focus.
  await firstDay.evaluate(button => button.addEventListener('mousedown', e => e.preventDefault(), { once: true }))
  await firstDay.click()
  assert.ok(await firstDay.evaluate(button => button === document.activeElement))
  await page.keyboard.press('ArrowRight')
  assert.ok(await page.locator('.day[data-date="2026-12-02"]:focus').count())
  await page.click('#expandDay')
  await page.waitForSelector('#day-modal:focus')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Control+k')
  const commands = page.locator('#commands-modal input')
  await commands.fill('abc')
  await page.keyboard.press('ArrowLeft')
  assert.equal(await commands.evaluate(input => input.selectionStart), 2)
  await page.keyboard.press('Escape')
  await page.waitForSelector('#commands-modal', { state: 'detached' })
  assert.ok(await page.locator('#day-modal').isVisible())
  assert.equal(await page.getAttribute('.day[aria-pressed=true]', 'data-date'), '2026-12-03')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#day-modal', { state: 'detached' })
  await page.keyboard.press('ArrowDown')
  await page.waitForSelector('.day[data-date="2026-12-10"]:focus')
  const todayButton = '.day[data-date="2026-12-30"]:focus[aria-pressed=true]'
  await page.keyboard.press('t')
  await page.waitForSelector(todayButton)
  await page.keyboard.press('ArrowRight')
  await page.waitForSelector('.day[data-date="2026-12-31"]:focus')
  await page.keyboard.press('f')
  await page.keyboard.press('t')
  await page.waitForSelector(todayButton)
  await page.keyboard.press('Enter')
  await page.waitForSelector('#day-modal:focus')
  assert.match(await page.innerText('#day-modal h2'), /30/)
  await page.keyboard.press('Escape')
  await page.waitForSelector(todayButton)
  await page.click('.full .day[data-date="2026-12-10"]')
  await page.waitForSelector('#day-modal:focus')
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.day[data-date="2026-12-13"]:focus')
  await page.keyboard.press('ArrowRight')
  await page.waitForSelector('.day[data-date="2026-12-14"]:focus')
  await quickAction('settings')
  await page.waitForSelector('#modal[data-view=settings]')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.day[data-date="2026-12-14"]:focus')
  await page.dblclick('.day[data-date="2026-12-16"]')
  await page.waitForSelector('#day-modal:focus')
  await quickAction('settings')
  await page.waitForSelector('#modal[data-view=settings]')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#day-modal:focus')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.getAttribute('.day[aria-pressed=true]', 'data-date'), '2026-12-17')
  await quickAction('filter')
  await page.waitForSelector('.finder input:focus')
  assert.equal(await page.locator('#day-modal').count(), 0)
  await page.selectOption('.finder select', 'missing')
  await page.mouse.move(0, 0)
  assert.equal(await firstDay.getAttribute('data-match'), 'true')
  await page.fill('.finder input', 'does-not-exist')
  assert.equal(await firstDay.getAttribute('data-match'), 'false')
  assert.equal(await firstDay.evaluate(el => getComputedStyle(el).opacity), '1')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.day[data-date="2026-12-17"]:focus')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.full', { state: 'detached' })
  await page.click('.day[data-date="2026-12-10"]')
  await page.keyboard.press('/')
  await page.waitForSelector('.finder input:focus')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.day[data-date="2026-12-10"]:focus')
  await page.keyboard.press('p')
  const planner = page.locator('#panel-Year-plan')
  await planner.locator('.yearToolbar select').selectOption('2026')
  await planner.locator('[data-pick="2026-12-31"]').click()
  await planner.locator('.annualList form .primary').waitFor()
  const overflow = () => planner.evaluate(panel => panel.scrollHeight - panel.clientHeight)
  assert.equal(await overflow(), 0, 'Year plan and booking action should fit without scrolling')
  const largeEnough = buttons => buttons.evaluateAll(items => items.length > 0 &&
    items.every(item => item.offsetWidth >= 24 && item.offsetHeight >= 24))
  await planner.locator('.largeDates').click()
  assert.ok(await largeEnough(planner.locator('[data-pick]')))
  assert.equal(await planner.locator('[data-pick="2026-12-31"]').getAttribute('aria-pressed'), 'true')
  await page.setViewportSize({ width: 1280, height: 720 })
  await planner.locator('.annualGrid').evaluate(grid => { grid.scrollTop = grid.scrollHeight })
  assert.ok(await planner.evaluate(panel => {
    const box = panel.getBoundingClientRect()
    return panel.querySelector('.annualGrid').scrollTop > 0 &&
      panel.querySelector('#planTotals').getBoundingClientRect().top >= box.top &&
      panel.querySelector('.annualList form .primary').getBoundingClientRect().bottom <= box.bottom
  }), 'Large dates should scroll independently of the booking actions')
  await planner.locator('.largeDates').click()
  await page.setViewportSize({ width: 1024, height: 768 })
  await planner.locator('.toggleSuggest').click()
  assert.equal(await overflow(), 0, 'Suggestion filters should fit above the full year on a laptop')
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  assert.ok(await planner.evaluate(panel => {
    const edge = panel.querySelector('.annualList').getBoundingClientRect().left
    const labels = [...panel.querySelectorAll('.annualFields label')]
    if (labels.some(label => label.scrollWidth > label.clientWidth)) return false
    return [...panel.querySelectorAll('[data-pick]')].every(button => {
      const { right, height } = button.getBoundingClientRect()
      return right <= edge && height >= parseFloat(getComputedStyle(button).fontSize)
    })
  }), 'Enlarged dates must fit their rows and stay clear of the totals')
  await page.click('#planner-close')
  await page.evaluate(() => { document.documentElement.style.fontSize = '' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.click('#title button')
  await page.click('#tab-Patterns')
  await page.locator('.heat button').nth(340).click()
  await page.click('.heatScale .largeDates')
  assert.ok(await largeEnough(page.locator('.heat button')))
  assert.ok(await page.locator('.heat button').nth(340).evaluate(day => {
    const box = day.closest('.heatScroller').getBoundingClientRect()
    const date = day.getBoundingClientRect()
    return day.getAttribute('aria-pressed') === 'true' && date.left >= box.left && date.right <= box.right
  }), 'Enlarging the heatmap must keep the selected date in view')
  await page.click('#close')

  // Closing issue suggestions must keep the draft. Stop at review, without posting to Jira.
  await page.click('#settings')
  await page.click('#tab-Jira')
  await page.click('#panel-Jira [role=checkbox]')
  await page.click('.settingsActions button.primary')
  await page.click('.day[data-date="2026-12-30"]')
  await page.click('#details .logTime')
  await page.route('**/issue/picker?**', route => route.fulfill({
    json: { sections: [{ issues: [{ key: 'DEMO-1', summaryText: 'Demo issue' }] }] }
  }))
  await page.fill('#editLog [name=comment]', 'Keep this comment')
  await page.fill('#editLog [name=issue]', 'DEMO-1')
  await page.waitForSelector('#issueOptions [role=option]')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#issueOptions', { state: 'hidden' })
  assert.equal(await page.inputValue('#editLog [name=comment]'), 'Keep this comment')
  await page.fill('#editLog [name=start]', '10:15')
  await page.fill('#editLog [name=duration]', '1:00')
  const review = Promise.withResolvers()
  await page.route('**/mypermissions?**', route => route.fulfill({
    json: { permissions: { WORK_ON_ISSUES: { havePermission: true } } }
  }), { times: 1 })
  await page.route('**/issue/DEMO-1?fields=summary', route => review.resolve(route), { times: 1 })
  await page.click('#editLog .primary')
  await page.waitForSelector('#editLog [name=duration]:disabled')
  assert.ok(await page.isDisabled('#editLog [name=comment]'))
  await (await review.promise).fulfill({ json: { key: 'DEMO-1', fields: { summary: 'Demo issue' } } })
  await page.waitForSelector('#confirmLog p:focus')
  assert.equal(await page.innerText('#confirmLog .logComment'), 'Keep this comment')
  await page.click('#close')

  await page.click('#prev')
  await page.waitForSelector('#days.weeks6')
  await page.waitForSelector('#syncState .syncTime')
  await page.click('#mark')
  await checkMark('2026-11-02')
  const activeDay = page.locator('#days button[tabindex="0"]')
  assert.equal(await activeDay.count(), 1)
  await activeDay.focus()
  await page.keyboard.press('Tab')
  assert.equal(await page.locator('#days :focus').count(), 0)
  await page.keyboard.press('Shift+Tab')
  assert.equal(await page.getAttribute('#days :focus', 'data-date'), '2026-11-02')
  await page.locator('#days').evaluate(table => Promise.all(table.getAnimations().map(a => a.finished)))
  const day = page.locator('.day[data-date="2026-11-04"]')
  const position = await day.boundingBox()
  await day.click()
  assert.deepEqual(await day.boundingBox(), position)
  assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), 900)
  const copy = page.locator('aside .copyAmount')
  assert.equal(await copy.innerText(), '')
  await copy.click()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), '12345.67')
  await page.click('#details [data-edit]')
  await page.fill('[name=note]', 'Unsaved note')
  for (const date of [5, 4]) {
    await page.locator('dialog[data-view=mark] .datePicker button').first().click()
    await page.click(`.datePopup .rdp-day:not(.rdp-outside) button:text-is("${date}")`)
    assert.equal(await page.inputValue('[name=note]'), date === 5 ? '' : 'Unsaved note')
  }
  await page.focus('[name=note]')
  await switchTo('en')
  await page.waitForSelector('[name=note]:focus')
  assert.equal(await page.inputValue('[name=note]'), 'Unsaved note')
  await page.click('#close')
  assert.equal(await page.getAttribute('#details [data-edit]', 'data-edit'), '2026-11-04')
  await page.setViewportSize({ width: 320, height: 640 })
  await page.waitForSelector('.mobileNav button')
  assert.ok(await page.locator('#refresh svg').isVisible(), 'Refresh needs an icon when its text is hidden outside the current month')
  async function checkDock() {
    assert.ok(await page.locator('.mobileNav button').evaluateAll(buttons => buttons.length > 0 && buttons.every(button => {
      const label = document.createRange()
      label.selectNodeContents(button.lastChild)
      const box = button.getBoundingClientRect()
      const text = label.getBoundingClientRect()
      return label.getClientRects().length === 1 && box.height >= 44 && box.right <= innerWidth &&
        text.left >= box.left && text.right <= box.right
    })), 'Mobile navigation labels must fit their tap targets without breaking words')
  }
  await checkDock()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  // When the grid is wider than the phone, swiping must reach Sunday without changing months.
  const touch = await context.newCDPSession(page)
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  for (const zoom of [125, 150, 200]) {
    await page.evaluate(percent => {
      document.documentElement.style.fontSize = `${percent}%`
      const grid = document.querySelector('.monthGrid')
      grid.scrollLeft = 0
      grid.scrollIntoView({ block: 'center' })
    }, zoom)
    for (let i = 0; i <= 8; i++) {
      await touch.send('Input.dispatchTouchEvent', {
        type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x: 268 - i * 31, y: 320 }]
      })
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForFunction(() => document.querySelector('.monthGrid').scrollLeft > 0)
    assert.ok(await day.isVisible(), `Swipe changed the month at ${zoom}%`)
  }
  await touch.detach()
  async function checkValueFits(selector) {
    assert.ok(await page.locator(selector).evaluate(field => {
      const style = getComputedStyle(field)
      const context = document.createElement('canvas').getContext('2d')
      context.font = style.font
      const width = field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      return context.measureText(field.selectedOptions?.[0].textContent ?? field.value).width <= width
    }), `${selector} clips its value at 200% text size`)
  }
  assert.ok(await page.locator('#next').evaluate(button => button.getBoundingClientRect().right <= innerWidth))
  await page.click('.actions button[aria-pressed]')
  await page.fill('.finder input', 'ABC-1234')
  await page.selectOption('.finder select', 'duplicates')
  await checkValueFits('.finder input')
  await checkValueFits('.finder select')
  await page.press('.finder input', 'Escape')
  await page.click('.mobileNav button:nth-child(3)')
  await page.click('.yearToolbar .periodNav button:last-child')
  await checkValueFits('.yearToolbar select')
  assert.ok(await page.locator('.yearKey').evaluate(key => key.scrollWidth <= key.clientWidth),
    'The planner legend must fit at 200% text size')
  assert.ok(await page.locator('.mobilePlanTools button:last-child').evaluate(button =>
    button.getBoundingClientRect().right <= innerWidth && button.scrollWidth <= button.clientWidth))
  await page.click('.mobileNav button:first-child')
  await page.evaluate(() => { document.documentElement.style.fontSize = '' })
  await day.click()
  for (let week = 0; week < 3; week++) await page.keyboard.press('ArrowDown')
  assert.ok(await page.locator('.day[data-date="2026-11-25"]:focus').evaluate(button => {
    const box = button.getBoundingClientRect()
    return box.top >= 0 && box.bottom <= document.querySelector('.mobileNav').getBoundingClientRect().top + 1
  }), 'Keyboard navigation should keep the active date above the dock')
  await page.setViewportSize({ width: 1440, height: 900 })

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
  const rows = await page.locator('.settingsLayout [role=tab]').evaluateAll(tabs => tabs.map(tab => tab.offsetTop))
  assert.equal(new Set(rows.slice(1).map((top, i) => top - rows[i])).size, 1, 'Settings rows should be evenly spaced in Polish')

  await page.click('#tab-Profile')
  const name = page.locator('#preferences [name=name]')
  const save = page.locator('.settingsActions button.primary')
  const original = await name.inputValue()
  await name.fill('')
  await save.click()
  await page.waitForSelector('#preferences [name=name][aria-invalid=true]:focus')
  const allowance = page.locator('#preferences [name=allowance]')
  const previous = await allowance.inputValue()
  await allowance.fill('18')
  assert.equal(await name.getAttribute('aria-invalid'), 'true')
  assert.ok(await page.locator('#preferences [role=alert]').isVisible())
  await allowance.fill(previous)
  await name.fill('  ')
  await page.click('#tab-Jira')
  await save.click()
  await page.waitForSelector('#preferences [name=name][aria-invalid=true]:focus')
  await name.fill(original)
  await save.waitFor({ state: 'detached' })
  await page.click('#tab-Jira')
  const token = page.locator('#preferences [name=token]')
  await page.route('**/myself*', route => route.fulfill({ status: 401, json: {} }), { times: 1 })
  await token.fill('invalid-token')
  await save.click()
  await page.waitForSelector('#preferences [name=token][aria-invalid=true]:focus')
  await token.fill('')
  await page.waitForSelector('#preferences [role=alert]', { state: 'detached' })
  assert.equal(await token.getAttribute('aria-invalid'), null)
  await page.keyboard.press('Escape')
  await page.waitForSelector('#preferences', { state: 'detached' })

  // Discard while Jira is validating a replacement token, then open a different dialog.
  await page.click('#settings')
  await name.fill('Discarded name')
  await page.click('#tab-Jira')
  await page.fill('#preferences [name=token]', 'replacement-token')
  const request = Promise.withResolvers()
  await page.route('**/myself*', route => request.resolve(route), { times: 1 })
  await save.click()
  await page.waitForSelector('#preferences [name=token]:disabled')
  const route = await request.promise
  assert.ok(await name.isDisabled())
  const aborted = page.waitForEvent('requestfailed', req => req === route.request())
  await page.keyboard.press('Escape')
  await page.click('.confirmation .primary')
  await page.click('#summary')
  await route.fulfill({ json: { accountId: 'demo', displayName: 'Test' } })
  await aborted
  assert.ok(await page.locator('dialog[data-view=summary]').isVisible())
  await page.click('#close')
  await page.click('#settings')
  assert.equal(await name.inputValue(), original)

  // A stale name-only draft must survive month changes without undoing another tab's contract.
  await name.fill('New name')
  await page.locator('.settingsLayout [role=tab]').filter({ hasText: 'Kopie' }).click()
  await page.keyboard.press('Escape')
  await page.waitForSelector('.confirmation')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.confirmation', { state: 'detached' })
  assert.equal(await page.inputValue('#preferences [name=name]'), 'New name')
  await page.waitForSelector('.simulate', { state: 'attached' })
  const second = await context.newPage()
  await second.goto(server.resolvedUrls.local[0])
  await second.fill('#unlock [name=password]', 'Demo-password-1')
  await second.click('#unlock button.primary')
  await second.click('#prev')
  await page.waitForSelector('.settingsActions [role=alert]')
  assert.equal(await name.inputValue(), 'New name')
  assert.equal(await save.count(), 0)
  await second.click('#next')
  await save.waitFor()
  await second.click('#settings')
  await second.click('#tab-Invoicing')
  await second.selectOption('#preferences [name=type]', 'UoP')
  await second.click('.settingsActions button.primary')
  await page.waitForSelector('.simulate', { state: 'detached' })
  await page.click('.settingsActions button.primary')
  await page.waitForSelector('#preferences', { state: 'detached' })
  await page.click('#settings')
  assert.equal(await page.inputValue('#preferences [name=name]'), 'New name')
  await page.click('#tab-Invoicing')
  assert.equal(await page.inputValue('#preferences [name=type]'), 'UoP')
  await page.click('#close')
  await page.setViewportSize({ width: 320, height: 640 })
  await page.click('.mobileNav button:last-child')
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  await checkDock()
  assert.ok(await page.locator('.settingsSearch').evaluate(field => field.clientWidth > 200))
  await name.fill('Mobile draft')
  await save.waitFor()
  await page.selectOption('.settingsPicker select', 'Backup & sync')
  await page.locator('.settingsPicker > span').filter({ hasText: 'Kopie' }).waitFor()
  await page.selectOption('.settingsPicker select', 'Profile')
  assert.equal(await name.inputValue(), 'Mobile draft')
  await name.focus()
  await page.waitForFunction(() => {
    const field = document.querySelector('#preferences [name=name]')
    const rect = field.getBoundingClientRect()
    return field === document.activeElement && rect.bottom <= document.querySelector('.settingsActions').getBoundingClientRect().top + 1 &&
      document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === field
  })
  for (const [width, height] of [[640, 360], [568, 320]]) {
    await page.setViewportSize({ width, height })
    for (const control of [save, name]) {
      await control.scrollIntoViewIfNeeded()
      assert.ok(await control.evaluate(el => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return [y + 1, y + height - 1].every(top => el.contains(document.elementFromPoint(x + width / 2, top)))
      }), `Settings control obscured at ${width}×${height}`)
    }
  }
  await page.setViewportSize({ width: 320, height: 640 })
  await page.fill('.settingsSearch', 'Jira')
  await page.press('.settingsSearch', 'Enter')
  await page.click('#panel-Jira .datePicker button')
  assert.ok(await page.locator('.datePopup').evaluate(popup =>
    popup.scrollWidth <= popup.clientWidth && popup.getBoundingClientRect().right <= innerWidth))
  await page.keyboard.press('Escape')
  await page.evaluate(() => { document.documentElement.style.fontSize = '' })
  await page.goBack()
  await page.waitForSelector('.confirmation')
  await page.keyboard.press('Escape')
  assert.equal(await page.inputValue('#preferences [name=name]'), 'Mobile draft')
  await page.click('.mobileNav button:first-child')
  await page.click('.confirmation .primary')
  await page.waitForSelector('#days.weeks6')
  await page.click('.mobileNav button:nth-child(4)')
  await page.click('.send .primary')
  await page.click('#download')
  await page.waitForSelector('#gmail')
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  assert.ok(await page.locator('.mobilePage, .mobilePage #content, .send .issued').evaluateAll(elements =>
    elements.every(e => e.scrollWidth <= e.clientWidth)), 'Email step should fit at 200% text size')
  await page.evaluate(() => { document.documentElement.style.fontSize = '' })
  for (const width of [320, 600, 601]) {
    await page.setViewportSize({ width, height: 740 })
    assert.ok(await page.locator('.send .issued').evaluate(label =>
      label.scrollWidth <= label.clientWidth && label.getBoundingClientRect().right <= innerWidth),
    `Email confirmation text should fit at ${width}px`)
  }
} finally {
  await browser.close()
  await server.close()
}
