import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { checkAccess, DeviceRevoked, forgetDevice, listDevices, profileState, registerDevice, syncShare, totalsState, versionPreview } from './share.js'
import { missingMonths, savedTotal } from './insights.js'
import { identity, jira, worklogs } from './jira.js'
import { localDay } from './month.js'

export function useShare(data, commit, paused, available, jiraState, disconnectRemote) {
  const [state, setState] = useState({})
  const task = useRef(null)
  const linked = data.share?.project
  const conflict = state.conflict
  const issue = jiraState === 'failed' ? 'Jira sync failed' : jiraState === 'disconnected' ? 'Jira disconnected' : ''
  const [devices, setDevices] = useState([])
  const content = useMemo(() => linked && profileState(data), [linked, data.name, data.contracts, data.marks,
    data.notes, data.extra, data.invoiceStart, data.invoiceUrl, data.issued, data.allowances, data.carryover, data.theme, data.closing, data.reports, data.plans, data.yearPlans])
  const totals = useMemo(() => linked && totalsState(data.history), [data.history, linked])

  useLayoutEffect(() => () => task.current?.abort(), [])
  useLayoutEffect(() => {
    if (paused && task.current?.automatic) task.current.abort()
    if (!linked && !paused) setState({})
  }, [paused, linked])

  async function run({ config = data.share, choice, id, automatic } = {}) {
    if (task.current || !config) return
    const controller = new AbortController()
    controller.automatic = automatic
    task.current = controller
    const { signal } = controller
    setState(old => ({ ...old, busy: true, error: '' }))
    try {
      if (!navigator.onLine) throw new Error('Offline. Changes will sync when you reconnect.')
      if (id) {
        const preview = await versionPreview({ ...data, share: config }, id, signal)
        setState({ ...preview, config, conflict })
        return
      }
      const result = await syncShare(data, config, signal, choice)
      if (result.patch) {
        const { share } = result.patch
        if (!result.conflict && (state.error || conflict || !share.seen || share.lastSync - share.seen >= 3600000 || share.head !== config.head ||
            share.issue !== issue || share.expires !== data.expires)) {
          try {
            await registerDevice(share, data.accountId, signal, { expires: data.expires, issue })
            share.seen = share.lastSync
            share.issue = issue
            share.expires = data.expires
          } catch {
            result.warning ||= 'Backup synced, but the device list could not be updated.'
          }
        }
        try {
          const others = result.devices.filter(f => !f.path.endsWith(`/${share.deviceId}.device`))
          setDevices(await listDevices(share, data.accountId, signal, others))
        } catch { result.warning ||= 'Device status unavailable.' }
        const updated = await commit(current => {
          signal.throwIfAborted()
          if (current.share !== data.share || profileState(current) !== profileState(data) ||
            totalsState(current.history) !== totalsState(data.history)) {
            throw new Error('Local data changed. Sync again to review the latest changes.')
          }
          return result.patch
        })
        if (automatic && available && !result.conflict && updated.extra === data.extra) {
          const missing = missingMonths(updated, localDay())
          if (missing.length) {
            const request = jira(updated, signal)
            await identity(request, updated.accountId)
            for (const month of missing) {
              setState({ busy: true, filling: month })
              const entries = await worklogs(request, updated.accountId, month, updated.extra)
              const saved = await savedTotal(entries, month, updated)
              await commit(current => {
                signal.throwIfAborted()
                if (current.share !== updated.share || current.extra !== updated.extra) throw new Error('Settings changed. Sync again.')
                if (current.month === month || current.history?.[month]?.time > saved.time) return {}
                return { history: { ...current.history, [month]: saved } }
              })
            }
          }
        }
      } else if (result.conflict && config.deviceId) {
        await registerDevice(config, data.accountId, signal, { expires: data.expires, issue: 'Share conflict' }).catch(() => {})
      }
      if (result.conflict && result.patch) {
        setState({ conflict: true, error: 'Another device saved changes. Sync again to compare versions.' })
      } else {
        const { patch, ...status } = result
        setState({ ...status, config: patch?.share ?? config })
      }
    } catch (e) {
      if (e instanceof DeviceRevoked) return disconnectRemote()
      if (!signal.aborted && config.deviceId && !id && navigator.onLine) {
        await registerDevice(config, data.accountId, signal, { expires: data.expires, issue: 'Share sync failed' }).catch(() => {})
      }
      if (!signal.aborted) setState(old => ({ ...old, busy: false, filling: '', error: e.name === 'TypeError'
        ? 'Cannot reach Share. Check your connection and project settings.' : e.message }))
    } finally {
      task.current = null
      if (signal.aborted) setState(old => ({ ...old, busy: false, filling: '' }))
    }
  }

  const auto = useEffectEvent(() => {
    if (!navigator.onLine || document.hidden) return
    if (!paused && !conflict) run({ automatic: true })
    else if (data.share?.deviceId) {
      checkAccess(data.share, data.accountId, AbortSignal.timeout(8000)).catch(e => {
        if (e instanceof DeviceRevoked) disconnectRemote()
      })
    }
  })
  useEffect(() => {
    if (!linked) return
    const check = () => auto()
    window.addEventListener('focus', check)
    window.addEventListener('online', check)
    document.addEventListener('visibilitychange', check)
    const timer = setInterval(check, 5 * 60000)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', check)
      window.removeEventListener('online', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [linked])
  useEffect(() => {
    if (!linked || paused || conflict || state.filling || state.error) return
    const timer = setTimeout(() => auto(), 2000)
    return () => clearTimeout(timer)
  }, [linked, paused, conflict, content, totals, available, !!state.filling, issue, data.expires])

  async function disconnect() {
    try {
      if (navigator.onLine && data.share.seen) {
        await forgetDevice(data.share, data.accountId, AbortSignal.timeout(6000)).catch(() => {})
      }
      await commit({ share: null })
      setState({})
    } catch (e) { setState({ error: e.message }) }
  }
  return { ...state, devices, run, disconnect, cancel: () => setState({}) }
}
