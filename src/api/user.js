import { request } from '../utils/request.js'
import { getPrimaryRole, saveSession, session, sessionRevision } from '../utils/session.js'

export const login = data => request('/user/login', { method: 'POST', data, auth: false })
export const getMe = (token, onDenied, role) => request('/user/me', { token, onDenied, role })

export function validateChange(oldPassword,newPassword,confirmation) {
  if (!oldPassword.trim() || !newPassword.trim()) return '请输入原密码和新密码'
  if (newPassword !== confirmation) return '两次输入的新密码不一致'
  if (oldPassword === newPassword) return '新密码不能与原密码相同'
  try {
    if ([oldPassword,newPassword].some(value=>encodeURIComponent(value).replace(/%[0-9A-F]{2}/g,'x').length>72))
      return '密码最多 72 个 UTF-8 字节，请缩短后重试'
  } catch { return '密码含无效字符，请重新输入' }
  return ''
}

export async function changePassword(owner,oldPassword,newPassword,confirmation) {
  if (!owner || owner!==session()) throw new Error('登录身份已变化，请返回账号页')
  const error=validateChange(oldPassword,newPassword,confirmation)
  if(error) throw new Error(error)
  return request('/user/changePassword',{method:'POST',data:{old_password:oldPassword,new_password:newPassword}})
}

let pending
let confirmed

export async function switchRole(owner, role) {
  if (!owner || owner !== session()) throw new Error('账号已切换')
  const result = await getMe(undefined, undefined, role)
  if (owner !== session() || result.data?.account !== owner.account ||
      !Array.isArray(result.data.roles) || !result.data.roles.includes(role) || !result.permissions?.includes(role)) {
    throw new Error('无法确认该身份，请刷新后再试')
  }
  saveSession(owner.account, owner.token, role)
  confirmed = { owner: session(), identity: result }
}

export function validateLogin(username, password) {
  return username.trim() && password.trim() ? '' : '请输入账号和密码'
}

// 只在刚登录后交接一次权限，刷新、重新进入时重新向服务端确认。
export function displayName(data) {
  const name = typeof data?.real_name === 'string' ? data.real_name.trim() : ''
  return name && !/^(?:\+?86)?1\d{10}$/.test(name.replace(/[\s-]/g, '')) ? name : '用户'
}

export function pageIdentity() {
  const initial = confirmed
  confirmed = null
  if (initial && initial.owner === session()) return Promise.resolve(initial.identity)
  return getMe()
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
  const identity = await getMe(token)
  const { permissions } = identity
  if (!getPrimaryRole(permissions)) {
    throw Object.assign(new Error('账号无访问权限，请联系管理员'), { code: 403 })
  }
  if (before !== session() || revision !== sessionRevision()) throw new Error('账号已切换')
  saveSession(username, token)
  confirmed = { owner: session(), identity }
}
