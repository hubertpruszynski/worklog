export function problem(code, params) {
  const key = `errors.${code}`
  return Object.assign(new Error(key), { key, params })
}
