import { useEffect, useState } from 'react'
import { useLanguage } from './i18n/LanguageProvider.jsx'
import { cities } from './weather.js'

export function useCitySearch(worldwide = false) {
  const { code } = useLanguage()
  const [query, setQuery] = useState(null)
  const [response, setResponse] = useState(null)
  const invalid = query && query.name.length < 2
  useEffect(() => {
    if (!query || invalid) return
    const controller = new AbortController()
    const { signal } = controller
    cities(query.name, signal, worldwide, code).then(results => {
      if (!signal.aborted) setResponse({ query, code, results })
    }).catch(() => {
      if (!signal.aborted) setResponse({ query, code, error: 'almanac.cityError' })
    })
    return () => controller.abort()
  }, [query, invalid, worldwide, code])

  function search(event) {
    event.preventDefault()
    setQuery({ name: event.currentTarget.elements.city.value.trim() })
  }
  const current = response?.query === query && response.code === code ? response : null
  return {
    search, reset: () => setQuery(null), results: current?.results,
    busy: !!query && !invalid && !current, error: invalid ? 'almanac.minCity' : current?.error
  }
}
