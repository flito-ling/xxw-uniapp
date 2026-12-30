// 先构建 H5，再在提供 Playwright 与 Chromium 的测试环境运行 node tests/h5.cjs。
// 所有请求都由测试拦截，页面与业务接口不访问外网。
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true })
    const page = await context.newPage()
    page.setDefaultTimeout(5000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const root = path.resolve('dist/build/h5')
    const origin = 'https://mobile.invalid'
    const calls = []
    let mode = 'ok'
    let token = 'fixture'
    await page.context().route('**/*', async route => {
      const req = route.request()
      const url = new URL(req.url())
      if (url.origin === origin) {
        const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
        if (!file.startsWith(root + path.sep)) return route.abort()
        return route.fulfill({ path: file })
      }
      const headers = { 'access-control-allow-origin': origin, 'access-control-allow-headers': '*' }
      if (req.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 })
      calls.push(url.pathname)
      if (url.pathname === '/user/login') {
        assert.equal(req.headers().authorization, undefined)
        await new Promise(resolve => setTimeout(resolve, 120))
        return route.fulfill({ headers, json: { code: 200, message: token, data: null } })
      }
      if(url.pathname==='/user/changePassword'){
        assert.equal(req.headers().authorization,'Bearer '+token)
        assert.equal(req.method(),'POST')
        const body=req.postDataJSON()
        assert.deepEqual(Object.keys(body).sort(),['new_password','old_password'])
        assert.equal(body.new_password,' new fixture ')
        if(mode==='uncertain')return route.abort()
        return route.fulfill({headers,json:{code:body.old_password==='test-only'?200:400}})
      }
      if (url.pathname !== '/user/me') return route.abort()
      assert.equal(req.headers().authorization, 'Bearer ' + token)
      if (mode === 'offline') return route.abort()
      if (mode === 'expired') return route.fulfill({ headers, status: 401, json: { code: 401 } })
      return route.fulfill({ headers, json: { code: 200, data: { real_name: token === 'fixture' ? '李华' : '陈晨' },
        permissions: mode === 'denied' ? [] : ['ROLE_STUDENT','ROLE_TEACHER'] } })
    })
    const visible = text => page.getByText(text, { exact: true }).first().waitFor()
    const fits = async () => assert.ok(await page.evaluate(() =>
      document.documentElement.scrollWidth <= window.innerWidth))
    await page.goto(origin + '/#/pages/index/index')
    await visible('账号登录')
    await fits()
    await page.screenshot({ path: 'dist/login.png' })
    const submit = page.locator('uni-button.action')
    await submit.click()
    await visible('请输入账号和密码')
    assert.equal(calls.length, 0)
    async function login() {
      await page.locator('input').first().fill('demo')
      await page.locator('input').last().fill('test-only')
      await submit.dblclick()
      await visible('李华')
      assert.equal(await page.getByText('demo', { exact: true }).count(), 0)
      await fits()
    }
    await login()
    await page.screenshot({ path: 'dist/roles.png' })
    assert.deepEqual(calls, ['/user/login','/user/me'])
    assert.equal(await page.locator('.heading').innerText(), '教师')
    await page.locator('.role').last().click()
    assert.equal(await page.locator('.heading').innerText(), '学生')
    mode = 'offline'
    await page.reload()
    await visible('重新加载')
    mode = 'denied'
    await page.getByText('重新加载').click()
    await visible('当前账号无访问权限')
    assert.equal(await page.locator('.role').count(), 0)
    mode = 'expired'
    await page.reload()
    await visible('登录已失效，请重新登录')
    mode = 'ok'
    await page.setViewportSize({ width: 320, height: 568 })
    await fits()
    const enterPassword=async(old,confirm=' new fixture ')=>{
      const fields=page.locator('input[type=password]:visible')
      await fields.nth(2).waitFor()
      assert.equal(await fields.count(),3)
      for(const [i,value] of [old,' new fixture ',confirm].entries()){
        await fields.nth(i).clear()
        await fields.nth(i).pressSequentially(value)
      }
      assert.equal(await fields.last().inputValue()===confirm,true)
      assert.ok(await fields.nth(1).inputValue()===' new fixture ')
      await fields.last().blur()
      await page.locator('uni-button.save').tap()
    }
    await login()
    await page.getByText('修改本人密码').click()
    await enterPassword('test-only','typo')
    await visible('两次输入的新密码不一致')
    assert.equal(calls.includes('/user/changePassword'),false)
    await enterPassword('wrong')
    await visible('原密码不正确或新密码不符合要求，请重新输入')
    assert.ok(await page.locator('input[type=password]:visible').evaluateAll(fields=>fields.length===3 && fields.every(f=>!f.value)))
    await enterPassword('test-only')
    await visible('密码已修改，请使用新密码登录')
    await fits()
    await login()
    await page.getByText('修改本人密码').click()
    mode='uncertain'
    await enterPassword('test-only')
    await visible('改密结果未确认，请先用新密码登录，如未生效再用原密码')
    assert.equal(calls.filter(p=>p==='/user/changePassword').length,3)
    mode='ok'
    await login()
    await page.getByText('退出登录', { exact: true }).click()
    await visible('退出')
    // 第一个标签页停留在确认框，第二个标签页退出后登录另一个账号。
    const other = await page.context().newPage()
    other.setDefaultTimeout(5000)
    await other.goto(origin + '/#/pages/index/index')
    await other.getByText('退出登录', { exact: true }).click()
    await other.getByText('退出', { exact: true }).click()
    token = 'second-fixture'
    await other.locator('input').first().fill('another')
    await other.locator('input').last().fill('test-only')
    await other.locator('uni-button.action').click()
    await other.getByText('陈晨', { exact: true }).waitFor()
    await other.close()
    await page.getByText('退出', { exact: true }).click()
    await visible('陈晨')
    await page.locator('.uni-modal__title').waitFor({ state: 'hidden' })
    await page.locator('uni-button.logout').click()
    await page.getByText('退出', { exact: true }).click()
    await visible('账号登录')
    await page.reload()
    await visible('账号登录')
    assert.deepEqual(errors, [])
    console.log('H5 页面验证通过，覆盖未登录直达、表单、切换身份、失败重试、权限撤销、过期与退出')
  } finally {
    await browser.close()
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
