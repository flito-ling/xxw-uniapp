import { request } from '../utils/request.js'
import { getPrimaryRole, saveSession, session, sessionRevision } from '../utils/session.js'

export const login = data => request('/user/login', { method: 'POST', data, auth: false })
export const getMe = (token, onDenied) => request('/user/me', { token, onDenied })

let pending
let confirmed

export function validateLogin(username, password) {
  return username.trim() && password.trim() ? '' : '请输入账号和密码'
}

// 只在刚登录后交接一次权限，刷新、重新进入时重新向服务端确认。
export function pagePermissions() {
  const initial = confirmed
  confirmed = null
  if (initial && initial.owner === session()) return Promise.resolve(initial.permissions)
  return getMe().then(result => result.permissions)
}

export function signIn(username, password) {
  if (pending) return pending
  pending = authenticate(username.trim(), password).finally(() => { pending = null })
  return pending
}

async function authenticate(username, password) {
  const error = validateLogin(username, password)
  if (error) throw new Error(error)
  const before = session()
  const revision = sessionRevision()
  const { message: token } = await login({ username, password })
  if (typeof token !== 'string' || !token.trim()) throw new Error('登录凭证无效')
  const { permissions } = await getMe(token)
  if (!getPrimaryRole(permissions)) {
    throw Object.assign(new Error('账号无访问权限，请联系管理员'), { code: 403 })
  }
  if (before !== session() || revision !== sessionRevision()) throw new Error('账号已切换')
  saveSession(username, token)
  confirmed = { owner: session(), permissions }
}
