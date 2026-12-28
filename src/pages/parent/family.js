import { computed, reactive } from 'vue'
import { children, feedbacks, files, messages, reports } from './preview.js'

export function createFamily() {
  const state = reactive({ childId: children[0].id, single: false, reads: {}, receipts: {} })
  const roster = computed(() => state.single ? children.slice(0, 1) : children)
  const child = computed(() => roster.value.find(c => c.id === state.childId))
  const teacher = subject => subject === 1 ? '许老师' : child.value.teacher
  const hasPublished = computed(() => child.value.id === 'summer')
  const exams = computed(() => hasPublished.value ? feedbacks : [])
  const materials = computed(() => hasPublished.value ? files : [])
  const summaries = computed(() => hasPublished.value ? reports : [])
  const inbox = computed(() => messages.filter(m => hasPublished.value || m.type !== '学习'))
  const readKey = (target, id) => [state.childId, target, id].join('/')
  function reset(single = false) {
    Object.assign(state, { single, childId: children[0].id, reads: {}, receipts: {} })
    for (const item of feedbacks.slice(1)) {
      mark('feedback', item.id)
      confirm(item.id, '已确认')
    }
  }
  function select(id) {
    if (roster.value.some(c => c.id === id)) state.childId = id
  }
  function mark(target, id) {
    state.reads[readKey(target, id)] = true
  }
  const seen = (target, id) => !!state.reads[readKey(target, id)]
  const receipt = id => state.receipts[readKey('feedback', id)]
  function confirm(id, status) {
    if (!exams.value.some(x => x.id === id) || !seen('feedback', id) || receipt(id)) return false
    if (!['已确认', '希望沟通'].includes(status)) return false
    state.receipts[readKey('feedback', id)] = status
    return true
  }
  const unread = computed(() => inbox.value.filter(m => !seen(m.target, m.key)).length)
  const unreadExams = computed(() => exams.value.filter(e => !seen('feedback', e.id)).length)
  reset()
  return { child, roster, teacher, exams, materials, summaries, inbox, unread, unreadExams,
    reset, select, mark, seen, receipt, confirm }
}
export const family = createFamily()

export function filterFiles(rows, subject, kind, month) {
  return rows.filter(row => (subject === null || subject === row.subject) &&
    (!kind || row.kind === kind) && (!month || row.date.startsWith(month)))
}
