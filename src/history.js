const draws = new Map()

export function anniversaries(calendar, date, today) {
  const day = date.slice(5)
  return calendar[day].filter(([year]) => year < Number(date.slice(0, 4)) &&
    `${String(year).padStart(4, '0')}-${day}` <= today)
}

export function drawEvent(day, events) {
  const key = `worklog:history:1:${day}:${events.length}`
  let seen = draws.get(key) ?? []
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (Array.isArray(saved) && saved.every(i => Number.isInteger(i) && events[i])) seen = saved
  } catch { /* Use the in-memory draw history when storage is disabled. */ }

  const last = seen.at(-1)
  if (seen.length >= events.length) seen = []
  const choices = events.map((_, i) => i).filter(i =>
    !seen.includes(i) && (events.length === 1 || i !== last))
  const index = choices[Math.floor(Math.random() * choices.length)]
  seen.push(index)
  draws.set(key, seen)
  try { localStorage.setItem(key, JSON.stringify(seen)) } catch { /* Already saved in memory. */ }
  return events[index]
}
