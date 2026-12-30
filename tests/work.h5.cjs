// 只读普通 H5 构建。各角色的接口由 work-fixture 拦截。
const { chromium } = require('playwright')
const path = require('node:path')
const assert = require('node:assert/strict')
async function run(){
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  const origin='https://work.invalid',root=path.resolve('dist/build/h5')
  try{
    const cases=['student','teacher','root','academic'].map(role=>[role,375])
    for(const width of [320,414]) for(const role of ['student','teacher']) cases.push([role,width])
    for(const width of [320,414]) for(const role of ['ROOT','ADMINISTRATOR']) cases.push(['management',width,role])
    const results=await Promise.allSettled(cases.map(async ([role,width,identity])=>{
      const page=await browser.newPage({viewport:{width,height:width===320?640:812},hasTouch:true})
      page.setDefaultTimeout(8500)
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      await page.route('**/*',route=>{
        const url=new URL(route.request().url())
        const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname))
        if(url.origin!==origin || !file.startsWith(root+path.sep))return route.abort()
        return route.fulfill({path:file})
      })
      const check=async(label,locator)=>{
        await locator.waitFor({state:'visible'})
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),label+' 页面横向溢出')
      }
      try{
        await require('./'+role+'.mobile.cjs')({page,origin,width,check,identity})
        assert.deepEqual(errors,[])
        console.log(identity||role,width,'工作台通过')
      }catch(e){
        console.error(identity||role,width,errors,(await page.locator('body').innerText()).slice(-230),e.message.slice(0,380))
        throw e
      }
    }))
    if(results.some(r=>r.status==='rejected'))process.exitCode=1
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
