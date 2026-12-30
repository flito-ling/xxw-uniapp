import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildSync} from 'esbuild'
import {createRequire} from 'node:module'
import {setImmediate as tick} from 'node:timers/promises'
import {attachmentType, balances, parentApi} from '../src/api/parentPortal.js'

// Exercise the page script and real request adapter with in-memory WeChat and HTTP boundaries.
const script=readFileSync('src/pages/family/home.vue','utf8').split('<script setup>')[1].split('</script>')[0]
  .replace(/import .* from '@dcloudio\/uni-app'/,'')
  .replace(/\/\/ #ifdef H5[\s\S]*?\/\/ #endif/g,'')
const source=buildSync({
  stdin:{contents:script+'\nexport {login,child,children,code,bind,unbind,show,respond,subscribe,switchChild,detail,unread,error,refresh,home,api,busy,file,showBinding,change,childIndex}',resolveDir:'src/pages/family'},
  bundle:true,write:false,platform:'node',external:['vue'],define:{
    'import.meta.env':JSON.stringify({VITE_PARENT_PORTAL:'true',VITE_MP_API_BASE_URL:'https://test.invalid'}),
    'process.env.UNI_PLATFORM':'"mp-weixin"'
  }
}).outputFiles[0].text

function fixture(){
  const hooks={},module={},students=[],calls=[]
  let action=null,read=null
  const uni={
    login:async()=>({code:'wx'}),showModal:({success})=>success({confirm:true}),
    request(r){
      const path=new URL(r.url).pathname.slice('/parent/v1'.length)
      const send=(data,code=200)=>r.success({statusCode:200,data:JSON.stringify({code,data})})
      calls.push([path,r.header,r.data])
      if(path==='/session')return send({token:'pg_test',template:'msg'})
      if(path==='/students')return send(students)
      if(path==='/bindings'){
        if(!r.data.confirm)return send({name:'王**'})
        const student={id:r.data.code[0],name:'王'+r.data.code[0]}
        students.push(student)
        return send(student)
      }
      if(path==='/bindings/B'){students.pop();return send(null)}
      if(path.endsWith('/home'))return send({messages:path.includes('/A/')?[{id:'exam',read_at:read,action}]:[],ledger:[]})
      if(path.endsWith('/receipt')){
        if(r.data.action==='READ')read='today'
        else action=r.data.action
        return send(null)
      }
      if(path.endsWith('/exam'))return send({title:'周考',action})
      send(null,403)
    }
  }
  const wx={requestSubscribeMessage:async()=>({msg:'reject'})}
  const setup=new Function('module','require','uni','wx','onLoad','onShow','onHide','onUnload',source)
  setup(module,createRequire(import.meta.url),uni,wx,...['load','show','hide','unload'].map(key=>fn=>{hooks[key]=fn}))
  hooks.load({})
  return {p:module.exports,hooks,uni,calls}
}
test('微信登录、核验、阅读及回复、拒订、多孩子切换与解绑',async()=>{
  const {p,calls,uni}=fixture()
  p.login();await tick()
  assert.equal(p.child.value,null)
  assert.equal(p.showBinding.value,true)
  p.code.value='A'.repeat(24);p.bind();p.bind();await tick()
  assert.equal(p.unread.value,1)
  assert.deepEqual(calls.filter(c=>c[0]==='/bindings').map(c=>c[2].confirm),[false,true])
  p.show('exam');await tick()
  assert.equal(p.unread.value,0)
  const modal=uni.showModal
  let prompt
  uni.showModal=opts=>{prompt=opts.content;opts.success({confirm:false})}
  p.respond('ACKNOWLEDGED');await tick()
  assert.match(prompt,/要提交“确认收到”吗/)
  assert.equal(calls.filter(c=>c[2]?.action==='ACKNOWLEDGED').length,0)
  uni.showModal=modal
  p.respond('REQUEST_CONTACT');await tick()
  assert.equal(p.detail.value.action,'REQUEST_CONTACT')
  p.subscribe();await tick()
  assert.match(p.error.value,/未订阅/)
  assert.equal(p.home.value.messages.length,1)
  p.code.value='B'.repeat(24);p.bind();await tick()
  assert.equal(p.detail.value,null)
  assert.equal(p.child.value.id,'B')
  assert.equal(p.childIndex.value,1)
  assert.equal(p.showBinding.value,false)
  p.switchChild(p.children.value[0]);await tick()
  assert.equal(p.child.value.id,'A')
  p.switchChild(p.children.value[1]);await tick()
  p.unbind();await tick()
  assert.equal(p.children.value.length,1)
  assert.deepEqual(calls[0][1],{})
  assert.ok(calls.slice(1).every(c=>c[1].Authorization==='Bearer pg_test' && !c[1]['X-Active-Role']))
})
test('切换孩子断网不展示原孩子，不允许错绑身份下解绑',async()=>{
  const {p,uni}=fixture()
  p.login();await tick()
  for(const name of ['A','B']){p.code.value=name.repeat(24);p.bind();await tick()}
  const paths=[]
  uni.request=r=>{paths.push(r.url);r.fail({errMsg:'offline'})}
  await p.switchChild(p.children.value[0])
  assert.equal(p.child.value,null)
  assert.equal(p.home.value,null)
  p.unbind();await tick()
  assert.equal(paths.length,1)
  assert.equal(p.showBinding.value,false)
})
test('绑定信息加载中和孩子首页读取失败时不误显示首次绑定，重试后恢复',async()=>{
  const {p,uni}=fixture()
  const original=uni.request
  let pending
  uni.request=r=>r.url.endsWith('/students')?pending=r:original(r)
  p.login();await tick()
  assert.equal(p.busy.value,true)
  assert.equal(p.showBinding.value,false)
  pending.success({statusCode:200,data:'{"code":200,"data":[]}'})
  await tick()
  assert.equal(p.showBinding.value,true)
  uni.request=r=>r.url.endsWith('/home')?r.fail({errMsg:'offline'}):original(r)
  p.code.value='A'.repeat(24);p.bind();await tick()
  assert.equal(p.home.value,null)
  assert.equal(p.showBinding.value,false)
  const failure=p.error.value
  assert.ok(failure)
  p.change(3)
  assert.equal(p.error.value,failure)
  uni.request=original
  await p.refresh()
  assert.equal(p.unread.value,1)
  assert.equal(p.showBinding.value,false)
  p.change(3)
  assert.equal(p.showBinding.value,true)
})
test('切后台后丢弃旧消息，恢复时重新鉴权，失效清屏',async()=>{
  const {p,hooks,uni}=fixture()
  p.login();await tick()
  p.code.value='A'.repeat(24);p.bind();await tick()
  let pending
  uni.request=r=>{pending=r}
  p.show('exam')
  hooks.hide()
  pending.success({statusCode:200,data:'{"code":200,"data":{"title":"旧内容"}}'})
  await tick()
  assert.equal(p.detail.value,null)
  assert.equal(p.home.value,null)
  uni.request=r=>r.success({statusCode:401})
  hooks.show();await tick()
  assert.equal(p.api.value,null)
  assert.match(p.error.value,/登录失效/)
})
test('附件网络失败不重试，权限撤销后不保留反馈和孩子资料',async()=>{
  const {p,uni}=fixture()
  p.login();await tick()
  p.code.value='A'.repeat(24);p.bind();await tick()
  p.show('exam');await tick()
  let attempts=0
  uni.request=r=>{attempts++;r.fail({errMsg:'timeout'})}
  p.file(false);p.file(false);await tick()
  assert.equal(attempts,1)
  assert.match(p.error.value,/刷新/)
  uni.request=r=>r.success({statusCode:200,data:'{"code":403}'})
  p.file(true);await tick()
  assert.match(p.error.value,/失效/)
  assert.equal(p.child.value,null)
  assert.equal(p.detail.value,null)
  assert.equal(p.home.value,null)
})
test('提醒旧链接必须先核对绑定再请求反馈',async()=>{
  const {p,hooks,calls}=fixture()
  hooks.load({binding:'removed',feedback:'old'})
  p.login();await tick()
  assert.match(p.error.value,/绑定已失效/)
  assert.deepEqual(calls.map(c=>c[0]),['/session','/students'])
})
test('未启用入口、零余额、长附件名及不支持的文件',()=>{
  assert.throws(()=>parentApi('pg_test'))
  assert.equal(attachmentType('复习'.repeat(70)+'.PDF'),'pdf')
  assert.throws(()=>attachmentType('资料.pdf.exe'))
  assert.deepEqual(balances([{course_id:'1',balance:0},{course_id:'1',balance:10}]),[{course_id:'1',balance:0}])
})
