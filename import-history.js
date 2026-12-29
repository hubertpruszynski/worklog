// Regenerate the offline asset from a local wikipedia-onthisday events.jsonl.
import { readFileSync, writeFileSync } from 'node:fs'
import { localDay } from './src/month.js'

const today = localDay()
const months = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' })
const uncertain = /\[(?:[^\]]*needed|vague|dubious|when\?|unreliable source)|\b(?:allegedly|unconfirmed|apocryphal|supposedly|traditional date|traditionally the date|date traditionally|traditional founding|claim has been disputed|is said to have|UFO sightings?|according to legend)\b/i
const days = {}
const seen = new Set()
for (const line of readFileSync(process.argv[2], 'utf8').trim().split('\n')) {
  const { date, year, month, day, category, event, source, source_url, license } = JSON.parse(line)
  if (category !== 'history' || source !== 'Wikipedia contributors' || license !== 'CC BY-SA 4.0') continue
  const instant = new Date(date)
  if (date > today || instant.toISOString().slice(0, 10) !== date || instant.getUTCFullYear() !== year ||
      instant.getUTCMonth() + 1 !== month || instant.getUTCDate() !== day ||
      source_url !== `https://en.wikipedia.org/wiki/${months.format(instant)}_${day}`) continue
  if (!event.trim() || uncertain.test(event) || seen.has(event)) continue
  seen.add(event)
  const key = date.slice(5)
  days[key] ??= []
  days[key].push([year, event])
}
if (Object.keys(days).length !== 366) throw new Error('Missing calendar dates')
const credits = 'Wikipedia contributors, CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Filtered and reformatted from https://github.com/mneedham/wikipedia-onthisday/blob/9f30eae49675c8e71453b332f83a6b6b3bb297d4/NOTICE.md'
const lines = Object.entries({ credits, ...days }).map(([key, value]) => `  "${key}": ${JSON.stringify(value)}`)
writeFileSync('src/onthisday.json', `{\n${lines.join(',\n')}\n}\n`)
console.log(`Selected ${seen.size} events through ${today}.`)
