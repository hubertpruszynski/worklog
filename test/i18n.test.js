import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { parseSync } from 'rolldown/utils'
import { detectLanguage, initialLanguage, languages, normalize } from '../src/i18n/languages.js'
import { translator } from '../src/i18n/messages.js'
import { releases } from '../src/releases.js'
import { airLabel, condition } from '../src/weather.js'
import { markKinds } from '../src/month.js'

const read = path => readFileSync(path, 'utf8')
function dictionary(code) {
  const entries = {}
  for (const file of globSync(`src/i18n/${code}/*.json`)) {
    const feature = file.split('/').pop().slice(0, -5)
    for (const [key, value] of Object.entries(JSON.parse(read(file)))) entries[`${feature}.${key}`] = value
  }
  return entries
}
const en = dictionary('en')
const pl = dictionary('pl')
const params = text => [...new Set(text.match(/\{\w+\}/g))].sort()

test('all languages have matching keys, parameters, plural forms and manifests', () => {
  for (const [code, { locale, manifest }] of Object.entries(languages)) {
    const messages = dictionary(code)
    const manifestData = JSON.parse(read(`public/${manifest}`))
    assert.equal(manifestData.lang, code)
    for (const key of new Set([...Object.keys(en), ...Object.keys(messages)])) {
      assert.ok(Object.hasOwn(messages, key) && Object.hasOwn(en, key), `${code}: ${key}`)
    }
    const forms = new Intl.PluralRules(locale).resolvedOptions().pluralCategories.sort()
    for (const [key, value] of Object.entries(messages)) {
      const label = `${code}: ${key}`
      assert.equal(typeof value, typeof en[key], label)
      if (typeof value !== 'string') assert.deepEqual(Object.keys(value).sort(), forms, label)
      for (const [form, text] of Object.entries(typeof value === 'string' ? { other: value } : value)) {
        assert.ok(text.trim(), label)
        assert.deepEqual(params(text), params(en[key][form] ?? en[key].other ?? en[key]), label)
      }
    }
  }
})

test('all historical release notes are translated', () => {
  for (const code of Object.keys(languages)) {
    const messages = dictionary(code)
    for (const { changes } of releases) for (const key of changes.flat()) assert.ok(messages[key], `${code}: ${key}`)
  }
})

// Keep the runtime domains independent of the dictionaries: parity alone misses a key removed in both.
test('dynamic labels cover every domain in every language', () => {
  const weather = new Set()
  for (let code = 0; code <= 100; code++) {
    weather.add(condition(code, false))
    weather.add(condition(code, true))
    weather.add(airLabel(code * 2))
  }
  const domains = {
    almanac: `grandma grandpa boys thursday andrew ${[...weather].join(' ')}
      newMoon waxingCrescent firstQuarter waxingGibbous fullMoon waningGibbous lastQuarter waningCrescent`,
    billing: `copyAmount copyMonth copyEnd copyToday fieldMonth fieldEnd fieldToday confirmation download submission
      reportName contractType monthlyRate unknownBilling calendar worklogs changeAdded changeEdited changeRemoved
      onLeave overDay long future duplicates changed titleReview titleReport titleInvoice titleEmail
      stepReview stepReport stepInvoice stepEmail continueReport continueInvoice continueEmail`,
    calendar: `missing overtime leave weekend duplicates holidayHint holidayHintDescription weekendHint weekendHintDescription
      schoolDay schoolDayDescription previewLeave previewLeaveDescription plannedDay plannedDayDescription confirmedOff confirmedOffDescription`,
    common: `required requiredCheckbox invalid minimum maximum minLength email url tabProfile tabJira tabInvoicing tabCalendar tabDaycard
      tabReminders tabBackupsync tabHelp tabYearplan tabFinddates tabLongweekends tabSaturdays tabDay tabSky tabWeather
      tabExplore tabOverview tabPatterns tabFinance tabRecap tabWorklogs tabLeave tabProjects tabMonths tabSummary tabBreakdown`,
    dates: `${markKinds.join(' ')} auto extra off upcoming complete short missing today onLeave newYear labour constitution
      assumption allSaints independence christmas boxingDay epiphany centenary christmasEve easter easterMonday pentecost corpusChristi`,
    errors: 'concurrent duplicate editDenied logDenied jira401 jira403 jira404 jira400 jira429 request writeDenied writeFailed',
    notifications: `all unread snoozed allEmpty unreadEmpty snoozedEmpty invoice invoiceDetail hours hoursDetail
      personal personalDetail expiry expiryDetail share backup leaveSettings personalSettings hoursSettings invoiceSettings
      leaveSchedule personalSchedule hoursSchedule invoiceSchedule`,
    school: 'winter spring summer christmas custom MEN OpenHolidays',
    settings: 'system light dark',
    share: `name language theme extra invoiceUrl invoiceStart contracts allowances carryover yearPlans notes marks plans
      issued closing reports billing saturday history initial restored merged failed disconnected conflict shareFailed`,
    year: `reached shorter finish shortfall month logged required balance invoice status none upcoming pending
      closed submitted ready inProgress`
  }
  for (const code of Object.keys(languages)) {
    const messages = dictionary(code)
    for (const [feature, ids] of Object.entries(domains)) {
      for (const id of ids.split(/\s+/)) assert.ok(messages[`${feature}.${id}`], `${code}: ${feature}.${id}`)
    }
  }
})

test('Polish copy differs from English except shared terms and names', () => {
  const shared = new Set(['Jira', 'Weekend'])
  assert.deepEqual(Object.keys(en).filter(key => en[key] === pl[key] && !shared.has(en[key])), [])
})

test('interface strings use dictionary keys, including accessibility labels and errors', () => {
  const identifiers = new Set([
    'CO3', 'Worklog', 'Jira', 'CC BY-SA 4.0', '· Europe/Warsaw', 'UoP', 'read:jira-user', 'read:jira-work',
    'https://', 'https://…', 'ABC-12, DEF-34', 'Ctrl K', 'Shift', 'Enter', 'Home', 'End', 'Esc',
    'Open-Meteo', 'CAMS ENSEMBLE', 'GeoNames', 'SunCalc', 'Name Day Calendar', 'A Day Is a Holiday (CC0)',
    'MEN', 'OpenHolidays (ODbL)'
  ])
  const problems = []
  const features = new Set(globSync('src/i18n/en/*.json').map(file => file.split('/').pop().slice(0, -5)))
  for (const file of globSync('src/**/*.{js,jsx}')) {
    const source = read(file)
    const { program, errors } = parseSync(file, source)
    assert.deepEqual(errors, [], file)
    function check(node) {
      if (!node || typeof node !== 'object') return
      const fail = value => problems.push(`${file}:${source.slice(0, node.start).split('\n').length} ${value}`)
      if (node.type === 'CallExpression' && ['t', 'keywords', 'problem'].includes(node.callee.name)) {
        const key = node.arguments[0]?.value
        if (typeof key === 'string' && !Object.hasOwn(en, node.callee.name === 'problem' ? `errors.${key}` : key)) fail(key)
      }
      if (node.type === 'Literal' && typeof node.value === 'string' && /^\w+\.\w+$/.test(node.value) &&
          features.has(node.value.split('.')[0]) && !Object.hasOwn(en, node.value)) fail(node.value)
      const literal = node.type === 'JSXText' ? node.value.trim()
        : node.type === 'JSXAttribute' && /^(title|alt|placeholder|aria-label|aria-description)$/.test(node.name.name)
          ? node.value?.value : null
      if (literal && /\p{L}{2}/u.test(literal) && !identifiers.has(literal)) fail(literal)
      for (const child of Object.values(node)) check(child)
    }
    check(program)
  }
  assert.deepEqual(problems, [])
})

test('an installation remembers the last language; new profiles detect the browser independently', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => 'pl' } })
  t.after(() => original ? Object.defineProperty(globalThis, 'localStorage', original) : delete globalThis.localStorage)
  assert.equal(initialLanguage(), 'pl')
  assert.equal(detectLanguage('en-GB'), 'en')
  assert.equal(detectLanguage('PL-pl'), 'pl')
  assert.equal(detectLanguage('pl'), 'pl')
  assert.equal(detectLanguage('de-DE'), 'en')
  assert.equal(normalize('JĘZYK Płatności ŁÓDŹ'), 'jezyk platnosci lodz')
})

test('display formatting follows the active language, including errors already in state', () => {
  const polish = translator('pl', pl)
  const english = translator('en', en)
  assert.equal(polish.monthName('2026-12'), 'Grudzień 2026')
  assert.equal(polish.longDate('2026-12-30'), 'środa, 30 grudnia')
  assert.equal(polish.shortDate('2026-12-30'), '30.12.2026')
  assert.equal(polish.compact(30600), '8 godz. 30 min')
  assert.equal(polish.amount(1234567).replaceAll('\u00a0', ' '), '12 345,67 zł')
  const error = { key: 'errors.shareHttp', params: { status: 503 } }
  assert.notEqual(polish.errorText(error), english.errorText(error))
  assert.match(polish.errorText(error), /503/)
  assert.equal(polish.errorText(new Error('Sensitive details')), pl['common.unknownError'])
  assert.equal(polish.shareChange('Calendar · 2026-12-10'), 'Kalendarz · 10.12.2026')
  assert.equal(polish.shareChange('restore/marks/2026-12-10'), 'Przywrócono: Kalendarz · 10.12.2026')
  assert.deepEqual([1, 2, 5, 12, 21, 22].map(count => polish.t('shell.carried', { count, date: 'x' })),
    ['one', 'few', 'many', 'many', 'many', 'few'].map((form, i) =>
      pl['shell.carried'][form].replace('{count}', [1, 2, 5, 12, 21, 22][i]).replace('{date}', 'x')))
})
