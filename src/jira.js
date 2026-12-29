import { localDay, shift } from './month.js'

const api = 'https://api.atlassian.com/ex/jira/975d4330-698d-4813-885c-8af5fd8df76f/rest/api/3/'
const incomplete = 'Jira returned incomplete data. Refresh to try again.'

export function jira({ address, token }, signal) {
  const credentials = new TextEncoder().encode(`${address}:${token}`)
  const authorization = `Basic ${btoa(String.fromCharCode(...credentials))}`
  return async path => {
    const options = {
      headers: { authorization, accept: 'application/json' },
      cache: 'no-store', credentials: 'omit', redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(45000)])
    }
    let response
    try {
      response = await fetch(api + path, options)
    } catch {
      throw new Error('Cannot reach Jira. Check your connection and browser access, then try again.')
    }
    if (!response.ok) {
      const endpoint = path.split('?')[0]
      const scope = endpoint === 'myself' ? 'read:jira-user' : 'read:jira-work'
      const errors = {
        401: 'Jira rejected the credentials. Check the email and replace an expired token.',
        403: `Access denied. Check Jira access and the ${scope} scope.`,
        404: 'Resource not found. Check issue access and extra keys.',
        429: 'Jira’s request limit was reached. Wait a minute before refreshing.'
      }
      throw new Error(`Jira ${endpoint} (${response.status}): ${errors[response.status] || 'Request failed. Try again.'}`)
    }
    return response.json().catch(() => { throw new Error(incomplete) })
  }
}

export async function identity(request, expected) {
  const me = await request('myself')
  if (!me?.accountId || !me.displayName) throw new Error('Jira could not verify your account. Check your token.')
  if (expected && me.accountId !== expected) throw new Error('This token belongs to another Jira account.')
  return me
}

export async function worklogs(request, accountId, month, extra) {
  const first = `${month}-01`
  // Jira's JQL timezone can differ from Warsaw. Filter the padded window locally.
  const from = shift(first, -2), until = shift(first, 2, 1)
  const jql = `worklogAuthor = currentUser() AND worklogDate >= "${from}" AND worklogDate < "${until}" ORDER BY key ASC`
  // Jira can reject cross-origin browser POSTs with "XSRF check failed".
  const search = new URLSearchParams({ jql, fields: 'summary', maxResults: 100 })
  const issues = new Map()
  const seen = new Set()
  while (true) {
    const page = await request(`search/jql?${search}`)
    if (!Array.isArray(page?.issues) || (page.isLast === false && !page.nextPageToken)) throw new Error(incomplete)
    for (const issue of page.issues) {
      if (!issue.key || typeof issue.fields?.summary !== 'string') throw new Error(incomplete)
      issues.set(issue.key, issue.fields.summary)
    }
    if (!page.nextPageToken) break
    if (seen.has(page.nextPageToken)) throw new Error(incomplete)
    seen.add(page.nextPageToken)
    search.set('nextPageToken', page.nextPageToken)
  }
  for (const key of extra) {
    if (issues.has(key)) continue
    const issue = await request(`issue/${encodeURIComponent(key)}?fields=summary`)
    if (!issue.key || typeof issue.fields?.summary !== 'string') throw new Error(incomplete)
    issues.set(issue.key, issue.fields.summary)
  }

  const entries = new Map()
  const queue = issues.entries()
  async function worker() {
    for (const [key, summary] of queue) {
      let startAt = 0
      while (true) {
        const query = new URLSearchParams({ startAt, maxResults: 100, startedAfter: Date.parse(from), startedBefore: Date.parse(until) })
        const page = await request(`issue/${encodeURIComponent(key)}/worklog?${query}`)
        if (!Array.isArray(page?.worklogs) || !Number.isInteger(page.total) || page.startAt !== startAt) throw new Error(incomplete)
        for (const log of page.worklogs) {
          if (!log.author?.accountId) throw new Error(incomplete)
          if (log.author.accountId !== accountId) continue
          const time = Date.parse(log.started?.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'))
          if (!Number.isFinite(time) || !log.id || !Number.isSafeInteger(log.timeSpentSeconds) || log.timeSpentSeconds < 0) throw new Error(incomplete)
          const date = localDay(time)
          if (!date.startsWith(month)) continue
          const previous = entries.get(log.id)
          if (previous && (previous.key !== key || previous.time !== time || previous.seconds !== log.timeSpentSeconds)) {
            throw new Error('Worklogs changed during sync. Refresh to try again.')
          }
          entries.set(log.id, { date, time, key, summary, seconds: log.timeSpentSeconds })
        }
        startAt += page.worklogs.length
        if (startAt >= page.total) break
        if (!page.worklogs.length) throw new Error(incomplete)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, issues.size) }, worker))
  return [...entries.values()].sort((a, b) => a.time - b.time)
}
