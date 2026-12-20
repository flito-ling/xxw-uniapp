// 来源 xxw-server-front-main/src/utils/jsonContract.js
// Protect integer tokens before JSON.parse; converting a rounded Number is too late.
export function parseLossless(text) {
  if (typeof text !== 'string' || !text) return text
  return JSON.parse(text.replace(/"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, token => {
    if (token[0] === '"' || /[.eE]/.test(token)) return token
    return Number.isSafeInteger(Number(token)) ? token : `"${token}"`
  }))
}
export function normalizeIds(value, key = '') {
  if (Array.isArray(value)) return value.map(v => normalizeIds(v, key.endsWith('_ids') ? 'id' : ''))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, normalizeIds(v, k)]))
  return value != null && (key === 'id' || key.endsWith('_id')) ? String(value) : value
}
