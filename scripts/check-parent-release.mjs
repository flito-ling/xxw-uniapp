import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {runInNewContext} from 'node:vm'

const dir=process.argv[2] || 'dist/build/mp-weixin'
const read=path=>readFileSync(join(dir,path),'utf8')
const project=JSON.parse(read('project.config.json'))
const app=JSON.parse(read('app.json'))
const pages=app.pages
const packagePages=['subPackages','subpackages'].flatMap(k=>(app[k]??[]).flatMap(p=>
  p.pages.map(page=>p.root.replace(/\/+$/,'')+'/'+page.replace(/^\/+/,''))
))
const issues=[]
if(project.projectname!=='新希望家校')issues.push('核对应用名称')
if(!/^wx[0-9a-f]{16}$/i.test(project.appid))issues.push('请配置学校微信 AppID')
if(project.setting?.urlCheck!==true)issues.push('请开启请求域名校验')
if(!pages.includes('pages/family/home')||!pages.includes('pages/login/login'))issues.push('缺少正式入口')
if([...pages,...packagePages].some(p=>p.replace(/^\/+/, '').startsWith('pages/parent/')))issues.push('禁止发布预览包')
for(const name of readdirSync(dir,{recursive:true}).filter(n=>/\.(js|json|wxml)$/.test(n))){
  if(/林知夏|林小满|启航一班/.test(read(name)))issues.push('发现预览记录 '+name)
}
if(pages.includes('pages/family/home')){
  const api=read('api/parentPortal.js')
  // 压缩后开关可能由局部变量导出，直接验证编译结果，不加载网络请求模块。
  const portal={}
  runInNewContext(api,{exports:portal,require(id){
    if(id!=='../utils/request.js')throw Error('家长模块存在未核实的依赖 '+id)
    return {}
  }},{timeout:1000,filename:'api/parentPortal.js'})
  if(portal.portalEnabled!==true)issues.push('请核对微信家长入口开关及编译结果')
  if(!read('pages/login/login.wxml').includes('/pages/family/home'))issues.push('登录页缺少家长入口')
  const request=read('utils/request.js')
  const base=key=>request.match(new RegExp(key+'\\s*:\\s*"([^"]*)"'))?.[1]
  const url=base('VITE_MP_API_BASE_URL')||base('VITE_API_BASE_URL')
  if(!URL.canParse(url)||new URL(url).protocol!=='https:')issues.push('请配置 HTTPS 接口地址')
  else console.log('请在微信控制台核对请求与资料接口域名',new URL(url).origin)
}
console.log('应用',project.projectname,'域名校验',project.setting?.urlCheck,'发现问题',issues.length)
for(const issue of issues)console.error(issue)
if(issues.length)process.exitCode=1
