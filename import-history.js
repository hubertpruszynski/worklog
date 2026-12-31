// Offline release data only. Ordinary builds never contact Wikipedia or the holiday source.
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { languages } from './src/i18n/languages.js'
import { localDay, shift } from './src/month.js'
import { funDays } from './src/funDays.js'

const dates = Array.from({ length: 366 }, (_, i) => shift('2024-01-01', i).slice(5))
const sections = { en: ['Births', 'Events'], pl: ['Urodzili się', 'Wydarzenia na świecie', 'Wydarzenia w Polsce'] }
const uncertain = /citation needed|dubious|when\?|allegedly|unconfirmed|apocryphal|supposedly|traditional date|traditionally the date|date traditionally|traditional founding|claim has been disputed|is said to have|UFO sightings?|according to legend|probabl[ey]|prawdopodob|przypuszczal|według legendy|niepotwierdz|niepewn|potrzebny przypis|\?|\(lub |\(or /i
const credits = 'Wikipedia contributors, CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Selected, filtered and reformatted; links point to source revisions.'
const invalid = /[<>{}[\]|]|&[#\w]+;|''|https?:/

function entries(source, day, births, group, today, seen) {
  const rows = []
  let year
  for (const raw of source.split('\n')) {
    const line = raw.trim()
    if (!line.startsWith('*')) continue
    let body
    if (line.startsWith('**')) body = line.slice(2).trim()
    else {
      const match = line.match(/^\*\s*\[\[(?:AD )?(\d{1,4})(?:\|\d+)?\]\]\s*(?:[–—-]\s*(.+)|:?)$/)
      year = Number(match?.[1])
      body = match?.[2]
    }
    if (!year || !body || uncertain.test(body)) continue
    const date = `${String(year).padStart(4, '0')}-${day}`
    if (date > today || new Date(date).toISOString().slice(0, 10) !== date) continue
    const page = births && body.match(/^\[\[([^|\]#:]+)(?:\|[^\]]+)?\]\]/)?.[1]
    if (births && (!page || invalid.test(page))) continue
    const text = body.replace(/\[\[(?:[^|\]]+\|)?([^[\]|]+)\]\]/g, '$1')
      .replace(/'{2,5}/g, '').replace(/\s*\((?:zm\.|d\.) [\d– ]+\)\.?$/, '').replace(/\s+/g, ' ').trim()
    if (!text || invalid.test(text) || (births && !text.includes(','))) continue
    const identity = births ? page : text
    if (seen.has(identity)) continue
    seen.add(identity)
    if (births) rows.push([year, text, text.startsWith(`${page},`) ? '' : page])
    else {
      const id = createHash('sha256').update(`${date}:${text}`).digest('base64url').slice(0, 12)
      rows.push([year, text, id, group])
    }
  }
  return rows
}

export function parsePage(code, day, page, today) {
  const revision = page.revisions?.[0]
  if (!revision?.slots?.main?.content || !Number.isInteger(revision.revid)) throw new Error(`Missing revision for ${code} ${day}`)
  const content = revision.slots.main.content.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref\b[^>]*?\/>|<ref\b[^>]*>[\s\S]*?<\/ref\s*>/gi, '')
    .replaceAll('&nbsp;', ' ').replaceAll('&ndash;', '–').replaceAll('&amp;', '&').replaceAll('\u00a0', ' ')
  const parts = content.split(/^==[ \t]*([^=\n]+?)[ \t]*==[ \t]*$/m)
  const blocks = new Map()
  for (let i = 1; i < parts.length; i += 2) blocks.set(parts[i], parts[i + 1])
  const [births, ...history] = sections[code]
  for (const section of sections[code]) {
    if (!blocks.has(section)) throw new Error(`Missing ${section} for ${code} ${day}`)
  }
  const seen = new Set()
  const events = history.flatMap((name, group) => entries(blocks.get(name), day, false, group, today, seen))
  const people = entries(blocks.get(births), day, true, 0, today, new Set()).reverse()
  if (code === 'pl') {
    const local = person => /,\s*polsk[ia]\b/i.test(person[1])
    const polish = people.filter(local), other = people.filter(person => !local(person))
    people.length = 0
    while (polish.length || other.length) people.push(...polish.splice(0, 3), ...other.splice(0, 2))
  }
  return { source: `https://${code}.wikipedia.org/w/index.php?oldid=${revision.revid}`, events, people }
}

export function validate(code, day, record) {
  const { events, people, source } = record
  if (!source.startsWith(`https://${code}.wikipedia.org/w/index.php?oldid=`) || !/\d+$/.test(source) ||
      events.length < 2 || people.length < 15 || (code === 'pl' && new Set(events.map(row => row[3])).size !== 2) ||
      new Set(events.map(row => row[2])).size !== events.length ||
      new Set(people.map(([, text, page]) => page || text.split(',')[0])).size !== people.length ||
      events.some(([, , id, group]) => !/^[\w-]{12}$/.test(id) || ![0, 1].includes(group)) ||
      [...events, ...people].some(([year, text]) => !Number.isInteger(year) || !text || invalid.test(text))) {
    throw new Error(`Incomplete or invalid ${code} data for ${day}`)
  }
}

async function request(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'CO3Worklog/2.4 (calendar dataset; https://co3.io/)' },
    signal: AbortSignal.timeout(45000), redirect: 'error' })
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  return response.json()
}

async function refresh(cache) {
  const load = file => JSON.parse(readFileSync(file, 'utf8'))
  const translations = load('fun-days.pl.json')
  const days = funDays(cache ? load(`${cache}/holidays.json`) : await request('https://adayisaholiday.com/holidays.json'))
  const selected = new Set(Object.values(days).flat())
  for (const name of new Set([...Object.keys(translations), ...selected])) {
    if (!selected.has(name) || !translations[name]?.trim() || translations[name] === name) throw new Error(`Review holiday: ${name}`)
  }
  const today = localDay()
  const target = 'src/almanac-data'
  const next = mkdtempSync('src/.import-')
  try {
    for (const code of Object.keys(languages)) {
      const titles = new Map(dates.map(day => {
        const title = new Date(`2024-${day}`).toLocaleDateString(code === 'en' ? 'en-US' : languages[code].locale,
          { month: 'long', day: 'numeric', timeZone: 'UTC' })
        return [title, day]
      }))
      const records = {}
      for (let i = 0; i < dates.length; i += 10) {
        const batch = [...titles.keys()].slice(i, i + 10)
        const params = new URLSearchParams({ action: 'query', prop: 'revisions', rvprop: 'ids|content',
          rvslots: 'main', titles: batch.join('|'), format: 'json', formatversion: 2 })
        const pages = cache ? batch.map(title => load(`${cache}/${code}-${titles.get(title)}.json`))
          : (await request(`https://${code}.wikipedia.org/w/api.php?${params}`)).query.pages
        for (const page of pages) {
          const day = titles.get(page.title)
          if (!day || records[day]) throw new Error(`Unexpected page: ${page.title}`)
          records[day] = parsePage(code, day, page, today)
          validate(code, day, records[day])
        }
        if (!cache) await delay(1000)
      }
      const occasions = {}
      for (const [day, names] of Object.entries(days)) {
        if (!dates.includes(day)) throw new Error(`Invalid holiday date: ${day}`)
        occasions[day] = [...new Set(names.map(name => code === 'pl' ? translations[name] : name))]
      }
      writeFileSync(`${next}/${code}.json`, JSON.stringify(occasions) + '\n')
      for (let month = 1; month <= 12; month++) {
        const mm = String(month).padStart(2, '0')
        const data = { credits }
        for (const day of dates.filter(date => date.startsWith(mm))) {
          if (!records[day]) throw new Error(`Missing ${code} ${day}`)
          data[day] = records[day]
        }
        // .gz triggers automatic HTTP decompression on some static hosts, including Vite preview.
        writeFileSync(`${next}/${code}-${mm}.bin`, gzipSync(JSON.stringify(data), { level: 9 }))
      }
      console.log(code, dates.length, 'dates,', ...['events', 'people'].map(field =>
        `${Object.values(records).reduce((n, item) => n + item[field].length, 0)} ${field}`))
    }
    const old = `${next}-old`
    if (existsSync(target)) renameSync(target, old)
    try { renameSync(next, target) } catch (error) {
      if (existsSync(old)) renameSync(old, target)
      throw error
    }
    rmSync(old, { recursive: true, force: true })
  } finally { rmSync(next, { recursive: true, force: true }) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await refresh(process.argv[2])
