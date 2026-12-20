// 来源 xxw-server-front-main/src/utils/schedule.js
export const dateText = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
export const today = () => dateText(new Date())
export function offset(day, delta) {
  const d = parseDate(day)
  d.setDate(d.getDate() + delta)
  return dateText(d)
}
export function week(day) {
  const start = 1 - (parseDate(day).getDay() || 7)
  return Array.from({ length: 7 }, (_, i) => offset(day, start + i))
}
export const parseDate = (value) => {
  if (value instanceof Date) return new Date(value.getFullYear(), value.getMonth(), value.getDate())
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').slice(0, 10))
  if (!match) return null
  const date = new Date(+match[1], +match[2] - 1, +match[3])
  return dateText(date) === match[0] ? date : null
}
export const occursOnDate = (schedule, value) => {
  const date = parseDate(value)
  if (!date || !schedule || schedule.status === 'CANCELLED') return false
  const text = dateText(date)
  return !!schedule.start_date && text >= schedule.start_date && (!schedule.end_date || text <= schedule.end_date) && (date.getDay() || 7) === Number(schedule.day_of_week)
}
