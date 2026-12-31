import { contractAt } from './month.js'
import { problem } from './problem.js'

// Keep the values shown when the draft opened, not a copy of the whole profile.
export function preferences(data) {
  const year = data.month.slice(0, 4)
  return {
    month: data.month, name: data.name, invoiceUrl: data.invoiceUrl ?? '', contract: contractAt(data.contracts, data.month),
    allowance: data.allowances?.[year], carried: data.carryover?.[year],
    address: data.address, token: data.token, expires: data.expires ?? '',
    writeWorklogs: !!data.writeWorklogs, extra: data.extra
  }
}

export function preferencePatch(current, month, original, draft) {
  if (current.month !== month) throw problem('concurrent')
  const latest = preferences(current)
  const year = month.slice(0, 4)
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const changed = key => !same(original[key], draft[key])
  // A token was verified with its address; carried leave was checked against its allowance.
  for (const group of [['address', 'token', 'expires'], ['allowance', 'carried']]) {
    if (group.some(changed) && group.some(key => !same(original[key], latest[key]))) throw problem('concurrent')
  }
  const patch = {}
  for (const [key, value] of Object.entries(draft)) {
    if (!changed(key) || same(value, latest[key])) continue
    if (!same(original[key], latest[key])) throw problem('concurrent')
    if (key === 'contract') patch.contracts = { ...current.contracts, [month]: value }
    else if (key === 'allowance' || key === 'carried') {
      const field = key === 'allowance' ? 'allowances' : 'carryover'
      patch[field] = { ...current[field] }
      if (value === undefined) delete patch[field][year]
      else patch[field][year] = value
    } else patch[key] = value
  }
  if (patch.token) patch.remoteDisconnected = false
  if (patch.extra) {
    patch.history = Object.fromEntries(Object.entries(current.history ?? {})
      .map(([key, saved]) => [key, { ...saved, stale: true }]))
  }
  return patch
}
