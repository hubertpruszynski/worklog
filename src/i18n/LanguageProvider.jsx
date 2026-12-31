import { createContext, useContext, useLayoutEffect, useState } from 'react'
import { detectLanguage, initialLanguage, languages, normalize } from './languages.js'
import { translator } from './messages.js'

const dictionaries = import.meta.glob('./*/*.json', { eager: true, import: 'default' })
const translations = {}
for (const code of Object.keys(languages)) {
  const messages = {}
  for (const [path, dictionary] of Object.entries(dictionaries)) {
    if (!path.startsWith(`./${code}/`)) continue
    const feature = path.split('/').pop().replace('.json', '')
    for (const [key, value] of Object.entries(dictionary)) messages[`${feature}.${key}`] = value
  }
  translations[code] = translator(code, messages)
}

export function keywords(key, params) {
  return normalize(Object.values(translations).map(({ t }) => t(key, params)).join(' '))
}

const Language = createContext(null)
export const useLanguage = () => useContext(Language)

export function LanguageProvider({ language, commit, children }) {
  const [device, setDevice] = useState(initialLanguage)
  const [newProfileLanguage, setNewProfileLanguage] = useState(() => detectLanguage())
  const [failed, setFailed] = useState(false)
  const code = language ?? device
  const current = translations[code]
  useLayoutEffect(() => {
    document.documentElement.lang = code
    document.querySelector('link[rel=manifest]').setAttribute('href', `./${languages[code].manifest}`)
    try { localStorage.setItem('worklog:language', code) } catch { /* The encrypted profile still works. */ }
  }, [code])
  function changeLanguage(next) {
    setFailed(false)
    if (commit) commit({ language: next }).catch(() => setFailed(true))
    else {
      setDevice(next)
      setNewProfileLanguage(next)
    }
  }
  return <Language value={{ ...current, changeLanguage, newProfileLanguage }}>
    {failed && <p role="alert">{current.t('common.saveFailed')}</p>}
    {children}
  </Language>
}

export function LanguageSwitch() {
  const { t, code, changeLanguage } = useLanguage()
  return <div id="language" role="group" aria-label={t('common.language')}>
    {Object.entries(languages).map(([id, { name }]) =>
      <button key={id} type="button" lang={id} aria-pressed={id === code} onClick={() => changeLanguage(id)}>{name}</button>)}
  </div>
}
