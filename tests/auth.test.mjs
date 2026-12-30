import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { signIn, getMe, pageIdentity, displayName, validateChange, changePassword } from '../src/api/user.js'
import { apiBase, request } from '../src/utils/request.js'
import { session, saveSession, logout, getPrimaryRole, getRoleProfile, roleMenu, pageRoles } from '../src/utils/session.js'
import { normalizeIds, parseLossless } from '../src/utils/jsonContract.js'

process.env.VITE_API_BASE_URL = '/api'
let stored, calls, redirects
globalThis.uni = {
  request(options) { calls.push(options) },
  getStorageSync() { return stored },
  setStorageSync(key, data) { stored = data },
  removeStorageSync() { stored = undefined },
  reLaunch({ url }) { redirects.push(url) }
}

beforeEach(() => {
  redirects = []
  logout()
  redirects = []
  calls = []
})

function respond(body, statusCode = 200) {
  calls.at(-1).success({ statusCode, data: JSON.stringify(body) })
}
const tick = () => new Promise(resolve => setImmediate(resolve))

test('本人改密按 UTF-8 字节限制并校验确认密码', () => {
  const limit = '密'.repeat(24)
  assert.equal(validateChange('old', limit, limit), '')
  assert.match(validateChange('old', limit+'a', limit+'a'), /72/)
  assert.match(validateChange('old', ' ', ' '), /请输入/)
  assert.match(validateChange('old', 'old', 'old'), /相同/)
  assert.match(validateChange('old', 'new ', 'new'), /不一致/)
})

test('切换账号后拒绝旧页面改密，当前账号只提交原密码与新密码并保留空格', async () => {
  saveSession('first', 'fixture')
  const owner = session()
  saveSession('second', 'other')
  await assert.rejects(changePassword(owner, 'old', 'new', 'new'), /身份已变化/)
  assert.equal(calls.length, 0)
  const result = changePassword(session(), ' old ', ' new ', ' new ')
  assert.deepEqual(calls[0].data, { old_password: ' old ', new_password: ' new ' })
  respond({ code: 200 })
  await result
})

test('开发代理与微信 HTTPS 网关不重复拼接前缀', () => {
  assert.equal(apiBase({ VITE_API_BASE_URL: '/api/' }), '/api')
  const mp = { UNI_PLATFORM: 'mp-weixin', VITE_API_BASE_URL: '/api' }
  assert.throws(() => apiBase(mp))
  assert.equal(apiBase({ ...mp, VITE_MP_API_BASE_URL: 'https://example.invalid/' }), 'https://example.invalid')
})

test('Web parseLossless 与 normalizeIds 约定，大整数往返及文本保留', () => {
  const raw = '{"id":42,"paper_id":9223372036854775807,"class_ids":[3,9007199254740993],"text":"12345678901234567890","amount":1.5}'
  const result = normalizeIds(parseLossless(raw))
  assert.deepEqual(JSON.parse(JSON.stringify(result)), {
    id: '42', paper_id: '9223372036854775807', class_ids: ['3','9007199254740993'],
    text: '12345678901234567890', amount: 1.5
  })
})

test('Web 角色顺序、菜单及未知角色', () => {
  const permissions = ['ROLE_VISITOR','ROLE_STUDENT','ROLE_TEACHER','ROLE_ADMINISTRATOR','ROLE_ROOT']
  assert.equal(getPrimaryRole(permissions), 'ROLE_ROOT')
  assert.equal(getRoleProfile(['ROLE_TEACHER','ROLE_ADMINISTRATOR']).label, '教务')
  assert.deepEqual(roleMenu(permissions).map(r => r.label), ['管理员','教务','教师','学生','访客'])
  assert.equal(getRoleProfile(['slides:read','ROLE_UNKNOWN']), null)
  assert.deepEqual(pageRoles(['ROLE_STUDENT'], ['ROLE_TEACHER']), [])
  assert.deepEqual(pageRoles(permissions, ['ROLE_TEACHER']), [{ code: 'ROLE_TEACHER', label: '教师' }])
})

test('退出后到达的权限结果不能重新登录', async () => {
  const result = signIn('demo','x')
  respond({ code: 200, message: 'fixture' })
  await tick()
  logout()
  respond({ code: 200, permissions: ['ROLE_TEACHER'] })
  await assert.rejects(result, /账号已切换/)
  assert.equal(session(), null)
})

test('损坏缓存和缺失令牌不能通过认证，允许重新登录', async () => {
  stored = { token: 123 }
  assert.equal(session(), null)
  const invalid = signIn('demo','x')
  respond({ code: 200, message: '', data: 'unexpected' })
  await assert.rejects(invalid, /登录凭证无效/)
  assert.equal(calls.length, 1)
  const next = signIn('demo','x')
  respond({ code: 200, message: 'fixture' })
  await tick()
  respond({ code: 200, permissions: ['ROLE_STUDENT'] })
  await next
  assert.equal(session().account, 'demo')
})

test('空白校验、连续点击仅一次登录、确认权限才保存、首次进入复用结果', async () => {
  await assert.rejects(signIn(' ', 'x'))
  const result = signIn(' demo ', ' x ')
  assert.equal(signIn('demo',' x '), result)
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].data, { username: 'demo', password: ' x ' })
  assert.equal(calls[0].url, '/api/user/login')
  assert.equal(calls[0].method, 'POST')
  assert.deepEqual(calls[0].header, {})
  respond({ code: 200, message: 'fixture', data: null })
  await tick()
  assert.equal(stored, undefined)
  assert.equal(calls[1].url, '/api/user/me')
  assert.equal(calls[1].header.Authorization, 'Bearer fixture')
  assert.equal(calls[1].dataType, 'text')
  respond({ code: 200, data: { real_name: ' 李华 ' }, permissions: ['ROLE_STUDENT'] })
  await result
  assert.deepEqual(stored, { account: 'demo', token: 'fixture' })
  const initial = await pageIdentity()
  assert.deepEqual(initial.permissions, ['ROLE_STUDENT'])
  assert.equal(displayName(initial.data), '李华')
  assert.equal(displayName({ account: '13800000000', real_name: ' ' }), '用户')
  assert.equal(displayName({ real_name: '13800000000' }), '用户')
  const refreshed = pageIdentity()
  respond({ code: 200, permissions: [] })
  assert.deepEqual((await refreshed).permissions, [])
  logout()
  assert.equal(stored, undefined)
  assert.deepEqual(redirects, ['/pages/login/login'])
})

for (const status of [200, 401]) {
  test('登录失败不重定向，受保护请求失效只跳转一次 HTTP ' + status, async () => {
    const login = signIn('demo','x')
    respond({ code: 401 }, status)
    await assert.rejects(login, /用户名或密码错误/)
    assert.equal(redirects.length, 0)
    saveSession('demo','a')
    const first = getMe()
    const second = getMe()
    respond({ code: 401 }, status)
    await assert.rejects(second, { code: 401 })
    calls[1].success({ statusCode: status, data: '{"code":401}' })
    await assert.rejects(first, { kind: 'stale' })
    assert.equal(session(), null)
    assert.deepEqual(redirects, ['/pages/login/login?expired=1'])
  })
}

test('权限确认失败不持久化，不跳转', async () => {
  for (const body of [{ code: 200, permissions: [] }, { code: 403 }, { code: 401 }]) {
    const login = signIn('demo','x')
    respond({ code: 200, message: 'fixture' })
    await tick()
    respond(body)
    await assert.rejects(login)
    assert.equal(stored, undefined)
    assert.equal(redirects.length, 0)
  }
})

test('旧响应不覆盖新权限或清除新会话', async () => {
  saveSession('old','a')
  const old = getMe()
  const expired = getMe()
  saveSession('new','b')
  calls[0].success({ statusCode: 200, data: '{"code":200,"permissions":["ROLE_ROOT"]}' })
  respond({ code: 401 })
  await assert.rejects(old, { kind: 'stale' })
  await assert.rejects(expired, { kind: 'stale' })
  assert.equal(session().account,'new')
})

test('网络、超时、HTTP、业务、非原始文本与非法成功码', async () => {
  saveSession('demo','a')
  for (const [kind, status, data] of [
    ['http', 503, 'offline'], ['business', 200, '{"code":403}'],
    ['format', 200, { code: 200 }], ['format', 200, '{"code":"200"}']
  ]) {
    const response = getMe()
    calls.at(-1).success({ statusCode: status, data })
    await assert.rejects(response, { kind })
  }
  const offline = getMe()
  calls.at(-1).fail({ errMsg: 'offline' })
  await assert.rejects(offline, { kind: 'network' })
  const timeout = signIn('demo','x')
  calls.at(-1).fail({ errMsg: 'timeout' })
  await assert.rejects(timeout, /结果未知/)
  assert.equal(calls.length, 6)
  assert.equal(session().account,'demo')
})

test('保留完整 Result 和二进制文件', async () => {
  saveSession('demo','a')
  const result = getMe()
  calls[0].success({ statusCode: 200, data: '{"code":200,"message":"OK","data":{"id":9007199254740993},"permissions":[]}' })
  assert.deepEqual(await result, { code: 200, message: 'OK', data: { id: '9007199254740993' }, permissions: [] })
  const file = request('/fixture', { file: true })
  const buffer = new ArrayBuffer(3)
  calls[1].success({ statusCode: 200, data: buffer })
  assert.equal((await file).data, buffer)
})
