// 角色优先级与 Web src/utils/permission.js 一致，手机端将教导显示为教务。
const roles = [
  ['ROLE_ROOT', '管理员'], ['ROLE_ADMINISTRATOR', '教务'],
  ['ROLE_TEACHER', '教师'], ['ROLE_STUDENT', '学生'], ['ROLE_VISITOR', '访客']
]

export function roleMenu(permissions) {
  if (!Array.isArray(permissions)) return []
  return roles.filter(([code]) => permissions.includes(code))
    .map(([code, label]) => ({ code, label }))
}

export const getRoleProfile = permissions => roleMenu(permissions)[0] || null
export const getPrimaryRole = permissions => getRoleProfile(permissions)?.code || ''

// 与 Web src/router/index.js 一致，先识别角色，再限制页面允许的身份。
export function pageRoles(permissions, allowedRoles = []) {
  return roleMenu(permissions).filter(role => !allowedRoles.length || allowedRoles.includes(role.code))
}

const key = 'xxw.session'
let current
let revision = 0
export const sessionRevision = () => revision

export function session() {
  const saved = uni.getStorageSync(key)
  if (current && saved?.token === current.token && saved.account === current.account && saved.role === current.role) return current
  if (!current && !saved) return null
  const valid = typeof saved?.token === 'string' && saved.token.trim() &&
    typeof saved.account === 'string' && saved.account.trim()
  if (current || valid) revision++
  current = valid ? saved : null
  return current
}

export function saveSession(account, token, role) {
  const next = { account, token }
  if (role) next.role = role
  try {
    uni.setStorageSync(key, next)
  } catch {
    throw new Error('无法保存登录状态，请检查设备存储空间')
  }
  revision++
  current = next
}

export function logout(expired = false, passwordState = '') {
  revision++
  current = null
  uni.removeStorageSync(key)
  const query = expired ? '?expired=1' : ['changed','unknown'].includes(passwordState) ? '?passwordState='+passwordState : ''
  uni.reLaunch({ url: '/pages/login/login' + query })
}
