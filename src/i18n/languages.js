export const languages = {
  en: { name: 'English', locale: 'en-GB', currency: 'PLN', hour: 'h', manifest: 'manifest.webmanifest' },
  pl: { name: 'Polski', locale: 'pl-PL', currency: 'zł', hour: 'godz.', manifest: 'manifest.pl.webmanifest' }
}

export const supported = code => typeof code === 'string' && Object.hasOwn(languages, code)
export function detectLanguage(locale = navigator.language) {
  const code = locale?.toLowerCase().split('-')[0]
  return supported(code) ? code : 'en'
}

export function initialLanguage() {
  try {
    const saved = localStorage.getItem('worklog:language')
    if (supported(saved)) return saved
  } catch { /* Storage may be disabled before login. */ }
  return detectLanguage()
}

export const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l')
