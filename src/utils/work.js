import { computed, ref, watch, onUnmounted } from 'vue'
import { session, roleMenu } from './session.js'
import { getMe, displayName } from '../api/user.js'
import { request } from './request.js'

const S = 'ROLE_STUDENT', T = 'ROLE_TEACHER', R = 'ROLE_ROOT', A = 'ROLE_ADMINISTRATOR'
// Web src/router/index.js 与 src/utils/operations.js
export const features = {
  home: ['工作台', [S,T,R,A]],
  schedule: ['我的课表', [S,T], 'schedule:read','class:read'],
  timetable: ['教务课表', [A,R], 'schedule:read'],
  exams: ['考试中心', [S], 'exam:read','student:exam'],
  homework: ['课后作业', [S], 'exam:read','student:homework'],
  practice: ['练习记录', [S], 'exam:read','student:practice'],
  analysis: ['个人学情', [S], 'analysis:read','analysis:students'],
  mistakes: ['错题本', [S], 'mistakes:read','question:read'],
  favorites: ['我的收藏', [S], 'collection:read','question:read'],
  classes: ['班级详情', [T,R,A], 'class:read'],
  teaching: ['作业与考试', [T,R,A], 'exam:read'],
  overview: ['考勤概览', [R,A], 'attendance:read','class:read'],
  staff: ['教职工档案', [R,A], 'user:read'],
  attendance: ['课堂考勤', [T,R], 'attendance:read','schedule:read','class:read'],
  absences: ['个人考勤', [S], 'attendance:read'],
  profile: ['个人中心', [S,T,R,A]]
}

export function openFeature(role, key) {
  uni.navigateTo({ url: '/pages/work/work?role=' + role + '&feature=' + key })
}

export async function workspace(owner, role, key) {
  // 同一页的并发旧响应不能重新放开已撤销的权限。重新进入时由 me 重新确认。
  const denied = ref(new Set())
  const update = codes => { for (const code of codes) denied.value.add(code) }
  const { permissions, data } = await getMe(undefined, update)
  const profile = roleMenu(permissions).find(item => item.code === role)
  const revoked = ref(false)
  const onPermissions = roles => {
    if (!roles.includes(role)) revoked.value = true
  }
  const can = op => !revoked.value && !denied.value.has(op)
  const allowed = name => !revoked.value && Object.hasOwnProperty.call(features, name) &&
    features[name][1].includes(role) && features[name].slice(2).every(can)
  const forbidden = () => Object.assign(new Error('当前账号无访问权限'), { code: 403 })
  if (!profile || !allowed(key)) throw forbidden()
  // 限制每一步链式请求，避免在切换账号后使用旧页面的账号和参数。
  async function call(op, path, data, method = data === undefined ? 'GET' : 'POST', file = false, uploadPath, idempotencyKey) {
    if (owner !== session()) {
      revoked.value = true
      throw new Error('账号已切换，请返回后重新进入')
    }
    if (!allowed(key) || !can(op)) throw forbidden()
    try {
      const result = await request(path, { data, method, file, uploadPath, idempotencyKey, onDenied: update, onPermissions })
      if (!allowed(key) || !can(op)) throw forbidden()
      return file ? result : result.data
    } finally {
      if (owner !== session()) revoked.value = true
    }
  }
  async function revalidate() {
    if (owner !== session()) return false
    const before = denied.value.size
    const current = await getMe(undefined, update)
    onPermissions(current.permissions || [])
    return owner === session() && current.data?.account === owner.account &&
      denied.value.size === before && allowed(key)
  }
  return { call, can, revalidate, role, profile, displayName: displayName(data), account: owner.account, key,
    get accessible() { return allowed(key) },
    get entries() {
      return Object.keys(features).filter(k => k !== 'home' && allowed(k))
        .map(id => ({ id, name: features[id][0] }))
    },
    manager: permissions.includes(A) || permissions.includes(R),
    student: role === S, title: features[key][0] }
}

export function useTask() {
  const state = ref('loading'), message = ref('')
  let version = 0
  function cancel() {
    version++
    state.value = 'loading'
    message.value = ''
  }
  onUnmounted(() => { version++ })
  async function run(load, apply) {
    const id = ++version
    state.value = 'loading'
    message.value = ''
    try {
      const value = await load()
      if (version !== id) return
      apply(value)
      state.value = ''
    } catch (error) {
      if (version !== id) return
      state.value = error.code === 403 ? 'forbidden' : 'error'
      message.value = error.message || '加载失败'
    }
  }
  return { state, message, run, cancel }
}

export function list(data) {
  if (!Array.isArray(data)) throw new Error('服务未返回有效列表')
  return data
}

// 本地分页的班级、考试与题目列表。切页或更换筛选时使在途详情失效。
export function usePagedDetails(filtered, filters, size) {
  const page = ref(1), selected = ref(''), detail = ref('')
  const visible = computed(() => filtered.value.slice((page.value - 1) * size, page.value * size))
  let version = 0
  function close() {
    version++
    selected.value = detail.value = ''
  }
  watch(filters, () => { page.value = 1; close() }, { flush: 'sync' })
  watch(page, close, { flush: 'sync' })
  watch(() => filtered.value.length, count => {
    page.value = Math.min(page.value, Math.max(1, Math.ceil(count / size)))
  })
  async function expand(key, fetchText) {
    if (selected.value === key) return close()
    const id = ++version
    selected.value = key
    detail.value = '正在读取…'
    try {
      const text = await fetchText()
      if (id === version) detail.value = text
    } catch (error) {
      if (id === version) detail.value = error.message
    }
  }
  return { page, visible, selected, detail, close, expand }
}

export function writeError(error) {
  return ['timeout','network','format'].includes(error.kind)
    ? '提交结果未知，请先重新查询确认' : error.message
}
