import { problem } from './problem.js'
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { checkAccess, DeviceRevoked, forgetDevice, profileState, registerDevice, totalsState } from './share.js'
import { syncProfile } from './shareSync.js'
import { jiraReader } from './jira.js'

export function useShare(data, commit, paused, available, jiraState, disconnectRemote) {
  const [state, setState] = useState({})
  const task = useRef(null)
  const linked = data.share?.project
  const conflict = state.conflict
  const issue = ['failed', 'disconnected'].includes(jiraState) ? jiraState : ''
  const [devices, setDevices] = useState([])
  const content = useMemo(() => linked && profileState(data), [linked, data.language, data.name, data.contracts, data.marks,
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
      if (!navigator.onLine) throw problem('offline')
      const status = await syncProfile(data, {
        config, choice, id, conflict, retry: state.error, issue, fill: automatic && available
      }, {
        commit, reader: jiraReader, signal, devices: setDevices,
        progress: month => setState({ busy: true, filling: month })
      })
      if (!signal.aborted) setState(status)
    } catch (e) {
      if (e instanceof DeviceRevoked) return disconnectRemote()
      if (!signal.aborted && config.deviceId && !id && navigator.onLine) {
        await registerDevice(config, data.accountId, signal, { expires: data.expires, issue: 'shareFailed' }).catch(() => {})
      }
      if (!signal.aborted) setState(old => ({ ...old, busy: false, filling: '', error: e.name === 'TypeError'
        ? problem('shareNetwork') : e }))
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
    } catch (e) { setState({ error: e }) }
  }
  return { ...state, devices, run, disconnect, cancel: () => setState({}) }
}
