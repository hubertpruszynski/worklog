import { problem } from './problem.js'
import { localDay, shift } from './month.js'

const api = 'https://api.atlassian.com/ex/jira/975d4330-698d-4813-885c-8af5fd8df76f/rest/api/3/'


export function retryDelay(header, attempt) {
  if (!header) return 1000 * 2 ** attempt
  const delay = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now()
  return Number.isFinite(delay) ? Math.max(0, delay) : 1000 * 2 ** attempt
}

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel)
      resolve()
    }, ms)
    function cancel() {
      clearTimeout(timer)
      reject(signal.reason)
    }
    signal.addEventListener('abort', cancel, { once: true })
  })
}

function options({ address, token }, signal) {
  const credentials = new TextEncoder().encode(`${address}:${token}`)
  const authorization = `Basic ${btoa(String.fromCharCode(...credentials))}`
  return {
    headers: { authorization, accept: 'application/json' },
    cache: 'no-store', credentials: 'omit', redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(45000)])
  }
}

export function jira(credentials, signal, onRetry) {
  return async path => {
    let response
    for (let attempt = 0; ; attempt++) {
      try {
        response = await fetch(api + path, options(credentials, signal))
        if (![408, 429, 500, 502, 503, 504].includes(response.status) || attempt === 2) break
      } catch {
        signal.throwIfAborted()
        response = null
        if (attempt === 2) throw problem('jiraNetwork')
      }
      const delay = retryDelay(response?.headers.get('Retry-After'), attempt)
      if (delay > 60000) throw problem('busy', { count: Math.ceil(delay / 60000) })
      onRetry?.(attempt + 1, delay)
      await wait(delay, signal)
    }
    if (!response.ok) {
      const endpoint = path.split('?')[0]
      const scope = endpoint === 'myself' ? 'read:jira-user' : 'read:jira-work'
      const { status } = response
      const code = [400, 401, 403, 404, 429].includes(status) ? `jira${status}` : 'request'
      throw problem(code, { status, scope })
    }
    return response.json().catch(() => { throw problem('incomplete') })
  }
}

export async function identity(request, expected) {
  const me = await request('myself')
  if (!me?.accountId || !me.displayName) throw problem('identity')
  if (expected && me.accountId !== expected) throw problem('token')
  return me
}

// Verify the account once, even when reading several months for a year report.
export async function jiraReader(data, signal, onRetry) {
  const request = jira(data, signal, onRetry)
  await identity(request, data.accountId)
  return (month, keys, progress) => worklogs(request, data.accountId, month, keys, progress)
}

// Jira Cloud returns Atlassian Document Format; older worklogs can contain plain text.
function commentText(node) {
  if (typeof node === 'string') return node
  if (!node || typeof node !== 'object') return ''
  if (node.type === 'hardBreak') return '\n'
  if (typeof node.text === 'string') return node.text
  if (Array.isArray(node.content)) {
    const inline = ['paragraph', 'heading', 'codeBlock'].includes(node.type)
    return node.content.map(commentText).join(inline ? '' : '\n')
  }
  const text = node.attrs?.text ?? node.attrs?.shortName ?? node.attrs?.url
  return typeof text === 'string' ? text : ''
}

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', timeStyle: 'medium' })
export const warsawTime = time => clock.format(time)
const startTime = log => Date.parse(log.started?.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'))

export async function searchIssues(request, query) {
  const params = new URLSearchParams({ query, currentJQL: 'created >= "1970-01-01" ORDER BY updated DESC', showSubTasks: true })
  const { sections } = await request(`issue/picker?${params}`)
  if (!Array.isArray(sections)) throw problem('incomplete')
  const matches = new Map()
  for (const section of sections) {
    for (const issue of section.issues ?? []) {
      if (/^[A-Z][A-Z0-9_]*-\d+$/.test(issue.key) && typeof issue.summaryText === 'string') {
        matches.set(issue.key, issue.summaryText)
      }
    }
  }
  return matches
}

export function warsawStart(date, start, original) {
  const time = start.length === 5 ? `${start}:00` : start
  const matches = t => Number.isFinite(t) && localDay(t) === date && warsawTime(t) === time
  if (matches(original)) return original
  const possible = ['+01:00', '+02:00'].map(offset => Date.parse(`${date}T${time}${offset}`)).filter(matches)
  if (possible.length !== 1) throw problem('warsaw')
  return possible[0]
}

export async function reviewWorklog(data, fields, log, signal) {
  if (!data.writeWorklogs || !data.token) throw problem('editing')
  const key = (log?.key ?? fields.issue).trim().toUpperCase()
  if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(key)) throw problem('issue')
  const date = fields.date
  if (!date.startsWith(`${data.month}-`)) throw problem('month')
  const time = warsawStart(date, fields.start, log?.time)
  const parts = fields.duration.trim().match(/^(\d{1,5}):([0-5]\d)(?::([0-5]\d))?$/)
  const seconds = parts && +parts[1] * 3600 + +parts[2] * 60 + +(parts[3] || 0)
  if (!seconds) throw problem('duration')
  const comment = fields.comment.trim()
  if (log && log.time === time && log.seconds === seconds && log.comment === comment) throw problem('unchanged')
  const request = jira(data, signal)
  const permissions = log ? ['EDIT_OWN_WORKLOGS', 'EDIT_ALL_WORKLOGS'] : ['WORK_ON_ISSUES']
  const [issue, access] = await Promise.all([
    request(`issue/${key}?fields=summary`),
    request(`mypermissions?${new URLSearchParams({ issueKey: key, permissions: permissions.join(',') })}`)
  ])
  if (issue.key !== key || typeof issue.fields?.summary !== 'string') throw problem('key')
  if (!permissions.some(p => access.permissions?.[p]?.havePermission === true)) {
    throw problem(log ? 'editDenied' : 'logDenied', { key })
  }
  return { key, summary: issue.fields.summary, date, time, seconds, comment, log }
}

// Keep mutations separate from the read retry loop. A lost response can mean a successful POST.
export async function saveWorklog(data, draft, signal) {
  const { key, log, date, time, seconds, comment, remove } = draft
  if (!data.writeWorklogs || !data.token || (remove && !log) || !date.startsWith(`${data.month}-`) ||
      !/^[A-Z][A-Z0-9_]*-\d+$/.test(key) || (log && (key !== log.key || !/^\d+$/.test(log.id)))) {
    throw problem('changed')
  }
  const request = jira(data, signal)
  await identity(request, data.accountId)
  const path = `issue/${key}/worklog` + (log ? `/${log.id}` : '')
  if (remove) {
    const { permissions } = await request(`mypermissions?issueKey=${key}&permissions=DELETE_OWN_WORKLOGS,DELETE_ALL_WORKLOGS`)
    if (!permissions?.DELETE_OWN_WORKLOGS?.havePermission && !permissions?.DELETE_ALL_WORKLOGS?.havePermission) {
      throw problem('deleteDenied', { key })
    }
  }
  const body = { started: new Date(time).toISOString().replace('Z', '+0000'), timeSpentSeconds: seconds }
  if (log) {
    const current = await request(path)
    if (current.author?.accountId !== data.accountId || String(current.id) !== log.id ||
        startTime(current) !== log.time || current.timeSpentSeconds !== log.seconds ||
        commentText(current.comment).trim() !== log.comment || (log.updated && log.updated !== current.updated)) {
      throw problem('owner')
    }
    if (current.visibility) body.visibility = current.visibility
    if (current.comment) body.comment = current.comment
  }
  if (comment !== (log?.comment ?? '')) {
    body.comment = { type: 'doc', version: 1, content: comment.split('\n').map(text =>
      ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] })) }
  }
  signal.throwIfAborted()
  const init = options(data, signal)
  if (!remove) init.headers['Content-Type'] = 'application/json'
  const response = await fetch(`${api}${path}?adjustEstimate=leave`, {
    ...init, method: remove ? 'DELETE' : log ? 'PUT' : 'POST', body: remove ? undefined : JSON.stringify(body)
  }).catch(() => null)
  if (!response || response.status === 408 || response.status >= 500) return null
  if (!response.ok) {
    const { status } = response
    throw problem([401, 403].includes(status) ? 'writeDenied' : 'writeFailed', { status })
  }
  if (remove) return response.status === 204 ? log.id : null
  const saved = await response.json().catch(() => null)
  return saved?.id && saved.author?.accountId === data.accountId ? String(saved.id) : null
}

export async function worklogs(request, accountId, month, extra, progress) {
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
    if (!Array.isArray(page?.issues) || (page.isLast === false && !page.nextPageToken)) throw problem('incomplete')
    for (const issue of page.issues) {
      if (!issue.key || typeof issue.fields?.summary !== 'string') throw problem('incomplete')
      issues.set(issue.key, issue.fields.summary)
    }
    if (!page.nextPageToken) break
    if (seen.has(page.nextPageToken)) throw problem('incomplete')
    seen.add(page.nextPageToken)
    search.set('nextPageToken', page.nextPageToken)
  }
  for (const key of extra) {
    if (issues.has(key)) continue
    const issue = await request(`issue/${encodeURIComponent(key)}?fields=summary`)
    if (!issue.key || typeof issue.fields?.summary !== 'string') throw problem('incomplete')
    issues.set(issue.key, issue.fields.summary)
  }

  const entries = new Map()
  let completed = 0
  progress?.(completed, issues.size)
  const queue = issues.entries()
  async function worker() {
    for (const [key, summary] of queue) {
      let startAt = 0, total
      while (true) {
        const query = new URLSearchParams({ startAt, maxResults: 100, startedAfter: Date.parse(from), startedBefore: Date.parse(until) })
        const page = await request(`issue/${encodeURIComponent(key)}/worklog?${query}`)
        if (!Array.isArray(page?.worklogs) || !Number.isSafeInteger(page.total) || page.startAt !== startAt ||
            startAt + page.worklogs.length > page.total || (startAt && page.total !== total)) throw problem('incomplete')
        total = page.total
        for (const log of page.worklogs) {
          if (!log.author?.accountId) throw problem('incomplete')
          if (log.author.accountId !== accountId) continue
          const time = startTime(log)
          if (!Number.isFinite(time) || !log.id || !Number.isSafeInteger(log.timeSpentSeconds) || log.timeSpentSeconds < 0) throw problem('incomplete')
          const date = localDay(time)
          if (!date.startsWith(month)) continue
          const id = String(log.id)
          const previous = entries.get(id)
          if (previous && (previous.key !== key || previous.time !== time || previous.seconds !== log.timeSpentSeconds)) {
            throw problem('sync')
          }
          entries.set(id, { id, date, time, key, summary, seconds: log.timeSpentSeconds,
            updated: log.updated, comment: commentText(log.comment).trim() })
        }
        startAt += page.worklogs.length
        if (startAt >= page.total) break
        if (!page.worklogs.length) throw problem('incomplete')
      }
      progress?.(++completed, issues.size)
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, issues.size) }, worker))
  return [...entries.values()].sort((a, b) => a.time - b.time)
}
