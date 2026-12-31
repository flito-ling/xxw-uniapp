// Local compilation only. No login, launch, upload or connection to a business API.
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {Script} from 'node:vm'
import assert from 'node:assert/strict'

const root=process.env.WECHAT_DEVTOOLS
if(!root)throw Error('请将 WECHAT_DEVTOOLS 设为微信开发者工具安装目录')
const tools=resolve(root,'resources/app.asar.unpacked/node_modules/wcc-exec')
for(const output of process.argv.length>2?process.argv.slice(2):['dist/build/mp-weixin']){
  const cwd=resolve(output)
  const files=readdirSync(cwd,{recursive:true}).map(path=>'./'+path.replaceAll('\\','/'))
  const {pages,lazyCodeLoading}=JSON.parse(readFileSync(join(cwd,'app.json'),'utf8'))
  const project=JSON.parse(readFileSync(join(cwd,'project.config.json'),'utf8'))
  for(const key of ['minified','minifyWXML','minifyWXSS','urlCheck']){
    assert.equal(project.setting[key],true,'未启用 '+key)
  }
  assert.equal(lazyCodeLoading,'requiredComponents')
  const crest=readFileSync(join(cwd,'static/school.png'))
  assert(crest.length<200*1024,'微信包校徽过大')
  console.log('微信包校徽',crest.readUInt32BE(16),'×',crest.readUInt32BE(20),crest.length,'字节')
  assert(pages.includes('pages/mark/mark')&&pages.includes('pages/sheet/sheet')&&pages.includes('pages/photo/photo')&&pages.includes('pages/attempt/attempt'))
  assert(!pages.some(p=>p.startsWith('pages/parent/')),'正式构建不得包含家长预览页')
  for(const page of pages)for(const suffix of ['.wxml','.js','.json'])assert(existsSync(join(cwd,page+suffix)),page+suffix)
  for(const file of files.filter(f=>f.endsWith('.js')))new Script(readFileSync(join(cwd,file),'utf8'),{filename:file})
  for(const [extension,binary] of [['.wxml','wcc'],['.wxss','wcsc']]){
    const input=files.filter(f=>f.endsWith(extension))
    assert(input.length>0)
    execFileSync(join(tools,binary+(process.platform==='win32'?'.exe':'')),input,{cwd,windowsHide:true,stdio:['ignore','ignore','inherit']})
    console.log(output,extension,input.length,'编译通过')
  }
}
