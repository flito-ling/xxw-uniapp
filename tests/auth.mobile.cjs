const assert = require('node:assert/strict')

module.exports = async ({ page, origin, check, width }) => {
  const exact = text => page.getByText(text, { exact: true })
  const shot = name => page.screenshot({ path: 'dist/' + width + '-' + name + '.png', scale: 'css' })
  const account = page.locator('input').first()
  const password = page.locator('input').last()
  const submit = page.locator('uni-button.action')
  const exit = exact('退出登录')
  const roles = ['ROLE_VISITOR','ROLE_STUDENT','ROLE_TEACHER','ROLE_ADMINISTRATOR','ROLE_ROOT']
  let logins = 0
  let permissions = roles
  let expired = false
  const heights = []
  async function inspect(target) {
    heights.push(Math.round((await target.boundingBox()).height))
  }
  await page.route(/\/user\/(login|me)$/, async route => {
    const req = route.request()
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-headers': '*' }
    if (req.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 })
    if (req.url().endsWith('/login')) {
      assert.equal(req.method(), 'POST')
      assert.equal(req.headers().authorization, undefined)
      assert.deepEqual(req.postDataJSON(), { username: 'demo', password: ' test ' })
      logins++
      return route.fulfill({ headers, json: logins === 1 ? { code: 401 } : { code: 200, message: 'fixture' } })
    }
    assert.equal(req.method(), 'GET')
    assert.equal(req.headers().authorization, 'Bearer fixture')
    return route.fulfill({ headers, json: expired ? { code: 401 } : { code: 200, permissions, data: { real_name: '李华' } } })
  })
  await page.goto(origin + '/#/pages/index/index')
  await check('登录页', submit)
  await page.locator('.crest img').waitFor({ state: 'attached' })
  await shot('login')
  const scroll = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
  await inspect(submit)
  await submit.tap()
  await check('空表单', exact('请输入账号和密码'))
  await account.fill(' demo ')
  await password.fill(' test ')
  await exact('显示').tap()
  assert.equal(await password.getAttribute('type'), 'text')
  await exact('隐藏').tap()
  assert.equal(await password.getAttribute('type'), 'password')
  await submit.tap()
  await check('密码错误', exact('用户名或密码错误'))
  await page.waitForFunction(() => document.querySelectorAll('input')[1].value === '', null, { timeout: 1000 })
  await password.fill(' test ')
  await password.press('Enter')
  await check('角色首页', exact('李华'))
  assert.equal(logins, 2)
  assert.equal(await page.locator('.heading').innerText(), '管理员')
  await shot('roles')
  await inspect(page.locator('.role').first())
  await page.locator('.role').last().tap()
  await check('切换身份', page.locator('.heading').getByText('访客'))
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await check('退出按钮', exit)
  await inspect(exit)
  await shot('bottom')
  await exit.tap()
  await check('确认退出', exact('退出'))
  await page.waitForFunction(() => {
    const modal = document.querySelector('uni-modal')
    return modal && !modal.getAnimations({ subtree: true }).some(a => a.playState === 'running')
  })
  await shot('dialog')
  await exact('取消').tap()
  await check('取消退出', exact('李华'))
  permissions = ['ROLE_STUDENT']
  await page.reload()
  await check('权限刷新', page.locator('.heading').getByText('学生'))
  assert.equal(await page.locator('.role').count(), 0)
  expired = true
  await page.reload()
  await check('业务过期', exact('登录已失效，请重新登录'))
  expired = false
  await account.fill('demo')
  await password.fill(' test ')
  await submit.tap()
  await check('重新登录', exit)
  await exit.tap()
  await exact('退出').tap()
  await check('退出后登录页', submit)
  console.log(width, { scroll, heights })
  assert.ok(heights.every(h => h >= 44), '触摸按钮高度不足 44px')
  assert.ok(scroll <= 1, '内容可完整显示时仍有空白滚动')
}
