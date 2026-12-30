import { parseLossless, normalizeIds } from './jsonContract.js'
import { session, logout } from './session.js'

export function apiBase(env) {
  const mp = env.UNI_PLATFORM === 'mp-weixin'
  const base = ((mp && env.VITE_MP_API_BASE_URL) || env.VITE_API_BASE_URL || '').trim()
  if (!(/^https:\/\/[^/]+/.test(base) || (!mp && /^\/(?!\/)/.test(base)))) {
    throw new Error('请先配置可用的 HTTPS 接口地址')
  }
  return base.replace(/\/+$/, '')
}

function failure(kind, message, code) {
  return Object.assign(new Error(message), { kind, code })
}

export async function request(path, {
  method = 'GET', data, auth = true, token, file = false, onDenied, onPermissions, role, uploadPath, idempotencyKey
} = {}) {
  const owner = auth && !token ? session() : null
  if (auth && !owner && !token) throw failure('auth', '请先登录', 401)
  const header = auth ? { Authorization: 'Bearer ' + (token || owner.token) } : {}
  if (owner && (role || owner.role)) header['X-Active-Role'] = role || owner.role
  if (idempotencyKey) header['Idempotency-Key'] = idempotencyKey
  const url = apiBase({
    UNI_PLATFORM: process.env.UNI_PLATFORM,
    VITE_API_BASE_URL: import.meta.env?.VITE_API_BASE_URL ?? process.env.VITE_API_BASE_URL,
    VITE_MP_API_BASE_URL: import.meta.env?.VITE_MP_API_BASE_URL
  }) + path
  const response = await new Promise((resolve, reject) => {
    const transport = {
      url, header, timeout: uploadPath ? 60000 : 15000,
      success: resolve,
      fail: err => reject(/timeout/i.test(err.errMsg)
        ? failure('timeout', method === 'GET' ? '请求超时，请重试' : '请求超时，提交结果未知')
        : failure('network', '网络连接失败，请检查网络后重试'))
    }
    if (uploadPath) uni.uploadFile({...transport,filePath:uploadPath,name:'file'})
    else uni.request({...transport,method,data,dataType:'text',responseType:file?'arraybuffer':'text'})
  })
  if (owner && owner !== session()) throw failure('stale', '账号已切换')
  const { statusCode, data: raw } = response
  // Web src/utils/operations.js 在错误响应中也同步限制。过期会话的响应已在上方排除。
  const headers = response.header || {}
  const key = Object.keys(headers).find(k => k.toLowerCase() === 'x-denied-operations')
  if (key && onDenied) onDenied(String(headers[key]).split(',').map(s => s.trim()).filter(Boolean))
  function check(code, kind) {
    if (code === 401) {
      if (owner) logout(true)
      throw failure(kind, auth ? '登录已失效，请重新登录' : '用户名或密码错误', code)
    }
    if (code === 403) throw failure(kind, '当前账号无访问权限', code)
    throw failure(kind, kind === 'http' ? '服务请求失败（' + code + '）' : '请求未成功，请稍后重试', code)
  }
  if (statusCode < 200 || statusCode >= 300) check(statusCode, 'http')
  if (file && raw instanceof ArrayBuffer) {
    if (!/json/i.test(headers['content-type'] || headers['Content-Type'] || '')) return response
  }
  let result
  try {
    // 文件接口也可能返回 JSON 错误，仅解码其中的业务码。
    const text = raw instanceof ArrayBuffer
      ? Array.from(new Uint8Array(raw), byte => String.fromCharCode(byte)).join('') : raw
    if (typeof text !== 'string') throw new Error()
    result = normalizeIds(parseLossless(text))
    if (typeof result?.code !== 'number') throw new Error()
  } catch {
    throw failure('format', '服务返回格式异常，请稍后重试')
  }
  if (owner && Array.isArray(result.permissions)) onPermissions?.(result.permissions)
  if (result.code !== 200) check(result.code, 'business')
  if (file) throw failure('format', '未收到文件')
  return result
}
