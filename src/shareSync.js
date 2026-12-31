import { listDevices, profileState, registerDevice, syncShare, versionPreview } from './share.js'
import { currentSnapshot, loadHistory } from './sync.js'
import { missingMonths } from './insights.js'
import { localDay } from './month.js'
import { problem } from './problem.js'

async function updateDevices(data, config, result, issue, retry, signal, devices) {
  const { share } = result.patch
  const due = !share.seen || share.lastSync - share.seen >= 3600000
  if (!result.conflict && (retry || due || share.head !== config.head ||
      share.issue !== issue || share.expires !== data.expires)) {
    try {
      await registerDevice(share, data.accountId, signal, { expires: data.expires, issue })
      Object.assign(share, { seen: share.lastSync, issue, expires: data.expires })
    } catch { result.warning ||= problem('devices') }
  }
  try {
    const others = result.devices.filter(f => !f.path.endsWith(`/${share.deviceId}.device`))
    devices(await listDevices(share, data.accountId, signal, others))
  } catch { result.warning ||= problem('deviceStatus') }
}

export async function syncProfile(data, { config, choice, id, conflict, retry, issue, fill },
  { commit, reader, signal, devices, progress }) {
  if (id) {
    const preview = await versionPreview({ ...data, share: config }, id, signal)
    return { ...preview, config, conflict }
  }
  const result = await syncShare(data, config, signal, choice)
  if (result.patch) {
    await updateDevices(data, config, result, issue, retry || conflict, signal, devices)
    const updated = await commit(current => {
      signal.throwIfAborted()
      if (current.share !== data.share || profileState(current) !== profileState(data) ||
          current.history !== data.history) throw problem('local')
      return result.patch
    })
    if (result.conflict) return { conflict: true, error: problem('remote') }
    if (fill && updated.extra === data.extra && currentSnapshot(updated, data.snapshot)) {
      const today = localDay()
      const missing = missingMonths(updated, today)
      if (missing.length) await loadHistory(updated, missing, {
        read: await reader(updated, signal), signal, today,
        progress: ({ month }) => progress(month),
        commit: patch => commit(current => {
          if (current.share !== updated.share) throw problem('settings')
          return patch(current)
        })
      })
    }
  } else if (result.conflict && config.deviceId) {
    await registerDevice(config, data.accountId, signal, { expires: data.expires, issue: 'conflict' }).catch(() => {})
  }
  const { patch, ...status } = result
  return { ...status, config: patch?.share ?? config }
}
