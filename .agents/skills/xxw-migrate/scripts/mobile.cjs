// Run from the mobile repo root. A scenario exports async ({ page, origin, check, width }).
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const { chromium } = require('playwright')

async function run() {
  const smoke = process.argv[2] === '--smoke'
  const scenario = smoke ? async ({ page, check }) => {
    await page.setContent('<meta name="viewport" content="width=device-width"><button onclick="this.textContent=42">Tap</button>')
    await page.getByText('Tap').tap()
    await check('tap', page.getByText('42'))
    const style = await page.addStyleTag({ content: 'body { width: 200vw }' })
    await assert.rejects(check('overflow', page.getByText('42')), /horizontal overflow/)
    await style.evaluate(node => node.remove())
    await check('restored', page.getByText('42'))
  } : require(path.resolve(process.argv[2]))
  const root = smoke ? null : fs.realpathSync('dist/build/h5')
  const origin = 'https://mobile.invalid'
  const browser = await chromium.launch(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' })
  let failed = false
  try {
    for (const [width, height] of [[320, 568], [375, 812], [430, 932]]) {
      const page = await browser.newPage({
        viewport: { width, height }, isMobile: true, hasTouch: true,
        deviceScaleFactor: 2, serviceWorkers: 'block'
      })
      page.setDefaultTimeout(6000)
      const errors = []
      page.on('pageerror', error => errors.push(error.name))
      let checks = 0
      try {
        await page.route('**/*', async route => {
          const url = new URL(route.request().url())
          if (!root || url.origin !== origin) return route.abort()
          let file
          try {
            file = fs.realpathSync(path.resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)))
          } catch { return route.abort() }
          if (!file.startsWith(root + path.sep) || !fs.statSync(file).isFile()) return route.abort()
          return route.fulfill({ path: file })
        })
        async function check(label, target) {
          await target.waitFor({ state: 'visible' })
          const metrics = await page.evaluate(() => ({
            viewport: innerWidth, content: document.documentElement.scrollWidth,
            touch: navigator.maxTouchPoints
          }))
          assert.ok(metrics.content <= width + 1, label + ' horizontal overflow')
          assert.equal(metrics.viewport, width, label + ' viewport')
          assert.ok(metrics.touch > 0, label)
          const box = await target.boundingBox()
          assert.ok(box && box.x >= -1 && box.x + box.width <= width + 1, label + ' clipped')
          checks++
        }
        await scenario({ page, origin, check, width })
        assert.ok(checks, 'Missing page checkpoint')
        assert.deepEqual(errors, [])
        console.log(width, height, 'PASS', checks)
      } catch (error) {
        failed = true
        console.error(width, height, 'FAIL', error.message)
      } finally {
        await page.context().close()
      }
    }
  } finally {
    await browser.close()
  }
  if (failed) process.exitCode = 1
}
run().catch(error => { console.error(error.message); process.exitCode = 1 })
