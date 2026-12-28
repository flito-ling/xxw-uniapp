import test from 'node:test'
import assert from 'node:assert/strict'
import { requests } from '../scripts/mobile-requests.mjs'

test('索引区分默认方法、带请求体的操作和显式 DELETE', () => {
  const rows = requests(`
    request('/user/me', { token })
    request('/user/login', { method: 'POST', data })
    ctx.call('read', '/list?start=' + start)
    ctx.call('create', '/items', payload)
    ctx.call('delete', '/items', payload, 'DELETE')
  `, 'sample.js')
  assert.deepEqual(rows.map(r => [r.method, r.path]), [
    ['GET', '/user/me'], ['POST', '/user/login'], ['GET', '/list'],
    ['POST', '/items'], ['DELETE', '/items']
  ])
})

test('索引保留动态路径后的子资源，无法确定的请求阻止生成', () => {
  const rows = requests("const path = '/histories/' + encodeURIComponent(id); ctx.call('read', path + '/paper')", 'sample.js')
  assert.equal(rows[0].path, '/histories/{param}/paper')
  assert.throws(() => requests('request(path)', 'sample.js'), /无法确认/)
  assert.throws(() => requests("request('/path', { method })", 'sample.js'), /无法确认/)
})
