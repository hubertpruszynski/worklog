const draws = new Map()

export function anniversaries(calendar, date, today) {
  const day = date.slice(5)
  return calendar[day].events.filter(([year]) => year < Number(date.slice(0, 4)) &&
    `${String(year).padStart(4, '0')}-${day}` <= today)
}

export function chooseEvent(events, saved, next, random) {
  const byId = new Map(events.map(row => [row[2], row]))
  const seen = new Set(Array.isArray(saved) ? saved.filter(id => byId.has(id)) : [])
  const last = [...seen].at(-1)
  if (!next && last) return { event: byId.get(last), seen: [...seen] }
  if (seen.size === events.length) seen.clear()
  let choices = events.filter(([, , id]) => !seen.has(id) && (events.length === 1 || id !== last))
  if (choices.some(row => row[3]) && choices.some(row => !row[3])) {
    let balance = 0
    for (const id of seen) balance += byId.get(id)[3] ? 1 : -1
    const local = balance ? balance < 0 : random() < 0.5
    choices = choices.filter(row => Boolean(row[3]) === local)
  }
  const event = choices[Math.floor(random() * choices.length)]
  return { event, seen: [...seen, event[2]] }
}

export function drawEvent(code, date, events, next = false) {
  const key = `worklog:history:2:${code}:${date}`
  let saved = draws.get(key)
  try {
    saved ??= JSON.parse(localStorage.getItem(key))
  } catch { /* Use the in-memory draw history when storage is disabled. */ }
  const { event, seen } = chooseEvent(events, saved, next, Math.random)
  try {
    localStorage.setItem(key, JSON.stringify(seen))
    draws.delete(key)
  } catch { draws.set(key, seen) }
  return event
}
