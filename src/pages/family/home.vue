<template>
  <view class="work">
    <view class="hero">
      <view class="kicker">新希望家校　·　家长服务</view>
      <view class="section">{{child?.name || '孩子的学习动态'}}</view>
      <view v-if="!portalEnabled">本校暂未开放家长服务</view>
      <template v-else-if="!api">
        <view>使用微信登录后，凭学校核发的一次性邀请码绑定孩子。</view>
        <button class="wechat" :disabled="busy" @click="login">微信登录</button>
      </template>
      <view v-else class="row account">
        <picker v-if="children.length>1" :value="childIndex" :range="children" range-key="name" :disabled="busy" @change="switchChild(children[$event.detail.value])">
          <view class="switch">切换孩子 ▾</view>
        </picker>
        <text v-else class="kicker">家长账号</text>
        <button class="utility" :disabled="busy" @click="refresh">刷新</button>
        <button class="utility" :disabled="busy" @click="logout">退出</button>
      </view>
    </view>
    <view v-if="busy && !home" class="caption progress">正在处理…</view>
    <view v-if="error" class="detail problem">
      {{error}}
      <button v-if="api && !home && !loaded" class="link" :disabled="busy" @click="refresh">重新加载</button>
    </view>
    <template v-if="api">
      <view v-if="child && home" class="tabs">
        <button v-for="(name,i) in tabs" :key="name" :class="{active:i===tab}" @click="change(i)">{{name}}<text v-if="i===2 && unread" class="unread">{{unread>99?'99+':unread}}</text></button>
      </view>
      <view v-if="showBinding" class="sheet binding">
        <view class="section">{{child?'绑定其他孩子':'绑定孩子'}}</view>
        <view class="caption">请向学校领取一次性邀请码，有效期 15 分钟。</view>
        <input v-model="code" class="search" :disabled="busy" placeholder="输入学校提供的 24 位邀请码" maxlength="24"/>
        <button class="verify" :disabled="busy || code.trim().length!==24" @click="bind">核对绑定信息</button>
      </view>
      <template v-if="home && child">
        <view v-if="detail" class="sheet">
          <button class="link" @click="change(tab)">‹ 返回</button>
          <view class="section">{{detail.title}}</view>
          <view v-if="detail.score!=null" class="tag">成绩　{{detail.score}} 分</view>
          <view class="body">{{detail.body}}</view>
          <button v-if="detail.file_name" class="file" :disabled="busy" @click="file(false)">预览 · {{detail.file_name}}</button>
          <button v-if="detail.file_name" class="link" :disabled="busy" @click="file(true)">保存或转发资料</button>
          <view v-if="detail.action" class="tag">{{receiptNames[detail.action]}}</view>
          <view v-else class="row actions">
            <button class="link" :disabled="busy" @click="respond('ACKNOWLEDGED')">确认收到</button>
            <button class="link" :disabled="busy" @click="respond('REQUEST_CONTACT')">希望老师联系</button>
          </view>
        </view>
        <template v-else>
          <view v-if="tab===0 || tab===2" class="sheet">
            <view class="row"><text class="section">{{tab===0?'最新反馈':'消息中心'}}</text><text class="tag">{{unread}} 条未读</text></view>
            <view v-if="!home.messages.length" class="caption">暂无已发布反馈</view>
            <view v-for="m in messages" :key="m.id" class="line" @click="show(m.id)">
              <view class="row"><text class="subject"><text v-if="!m.read_at" class="dot">●　</text>{{m.title}}</text><text class="arrow">›</text></view>
              <view class="caption">{{m.published}}　{{receiptNames[m.action] || (m.read_at?'已读':'未读')}}</view>
            </view>
            <button v-if="tab===0 && home.messages.length>3" class="link" @click="change(2)">查看全部</button>
            <button v-if="tab===2 && templateId" class="link" @click="subscribe">订阅下一次反馈提醒</button>
          </view>
          <template v-if="tab===0">
            <view class="sheet">
              <view class="section">未来七天课表</view>
              <view v-if="!home.lessons.length" class="caption">暂无排课</view>
              <view v-for="(l,i) in home.lessons" :key="i" class="line">
                <view class="row"><text class="subject">{{l.course}}</text><text class="tag">{{l.day===today()?'今天':l.day}}</text></view>
                <view class="caption">{{l.time}}{{l.classroom?'　'+l.classroom:''}}</view>
              </view>
            </view>
            <view class="sheet">
              <view class="section">近期考勤</view>
              <view v-if="!home.marks.length" class="caption">暂无已登记的考勤</view>
              <view v-for="(m,i) in home.marks" :key="i" class="line row">
                <view>{{m.course}}<view class="caption">{{m.day}}</view></view>
                <text class="tag" :class="{attention:['ABSENT','LATE','LEAVE'].includes(m.status)}">{{labels[m.status] || m.status}}</text>
              </view>
            </view>
            <view class="sheet">
              <view class="section">剩余课时</view>
              <view v-if="!accounts.length" class="caption">学校暂未同步课时台账</view>
              <view v-for="a in accounts" :key="a.course_id" class="line">
                <view class="row" @click="course=course===a.course_id?'':a.course_id">
                  <text>{{a.course}}</text><text class="tag">{{a.balance}} {{a.unit}} ▾</text>
                </view>
                <view class="caption">截至 {{a.time}}</view>
                <template v-if="a.course_id===course">
                  <view v-for="(v,i) in movements" :key="i" class="line">{{v.time}} · {{v.reason}}　{{v.movement}}　余 {{v.balance}} {{v.unit}}</view>
                </template>
              </view>
            </view>
          </template>
          <template v-if="tab===1">
            <view class="sheet">
              <view class="section">已发布的考试成绩</view>
              <view v-if="!home.messages.length" class="caption">暂无教师发布的考试反馈</view>
              <view v-for="m in home.messages" :key="m.id" class="line" @click="show(m.id)">
                <view class="row"><text class="subject">{{m.title}}</text><text class="arrow">›</text></view>
                <view class="score">{{m.score==null?'暂无成绩':m.score+' 分'}}<text v-if="m.maximum!=null" class="caption"> / 满分 {{m.maximum}}</text></view>
                <view class="caption">{{m.subject}}　{{m.exam_date}}</view>
              </view>
            </view>
            <view class="sheet">
              <view class="section">作业完成情况</view>
              <view v-if="!home.homework.length" class="caption">暂无作业</view>
              <view v-for="(h,i) in home.homework" :key="i" class="line row">
                <view>{{h.name}}<view class="caption">{{h.start}}</view></view>
                <text class="tag" :class="{attention:!h.submitted}">{{h.submitted?'已提交':'未提交'}}</text>
              </view>
            </view>
            <view class="sheet">
              <view class="section">学习报告</view>
              <view v-if="!home.reports.length" class="caption">暂无已发布报告</view>
              <view v-for="(r,i) in home.reports" :key="i" class="line">
                <view @click="report=report===i?-1:i">{{r.subject}} · {{r.label}} ▾<view class="caption">{{r.period}}　{{r.teacher}}</view></view>
                <template v-if="report===i">
                  <view v-for="(fact,k) in r.facts" :key="k">{{fact}}</view>
                  <view v-for="(f,k) in r.fields" :key="k" class="body">{{f.title}}　{{f.body}}</view>
                </template>
              </view>
            </view>
            <view class="sheet">
              <view class="section">学习资料</view>
              <view v-if="!files.length" class="caption">暂无反馈附件</view>
              <view v-for="m in files" :key="m.id" class="line" @click="show(m.id)">{{m.file_name}}　›</view>
            </view>
          </template>
          <view v-if="tab===3" class="sheet contacts">
            <view class="section">联系学校</view>
            <view v-if="!home.contacts.length" class="caption">暂无授权公开的联系方式</view>
            <view v-for="(c,i) in home.contacts" :key="i" class="line">
              <view>{{c.name}}</view>
              <button v-if="c.phone" class="link" @click="phone(c.phone)">拨打 {{c.phone}}</button>
              <button v-if="c.wechat" class="link" @click="copy(c.wechat)">复制工作微信号</button>
            </view>
          </view>
          <button v-if="tab===3" class="link danger" :disabled="busy" @click="unbind">解除与{{child.name}}的绑定</button>
        </template>
      </template>
    </template>
  </view>
</template>
<script setup>
import {ref,shallowRef,computed} from 'vue'
import {onLoad,onShow,onHide,onUnload} from '@dcloudio/uni-app'
import {portalEnabled,loginParent,parentApi,balances,receiptNames,labels,attachmentType} from '../../api/parentPortal.js'
import {today} from '../../utils/calendar.js'
const tabs=['首页','学习','消息','我的']
const api=shallowRef(null),children=ref([]),child=ref(null),home=ref(null),detail=ref(null),tab=ref(0)
const report=ref(-1),course=ref(''),busy=ref(false),error=ref(''),code=ref(''),templateId=ref('')
// 只有绑定列表正常返回且为空时，才提示首次绑定。
const loaded=ref(false)
const showBinding=computed(()=>loaded.value && (!children.value.length || (!!home.value && tab.value===3 && !detail.value)))
const childIndex=computed(()=>Math.max(0,children.value.findIndex(c=>c.id===child.value?.id)))
const unread=computed(()=>home.value?.messages.filter(m=>!m.read_at).length || 0)
const messages=computed(()=>tab.value===0?home.value?.messages.slice(0,3):home.value?.messages)
const files=computed(()=>home.value.messages.filter(m=>m.file_name))
const accounts=computed(()=>balances(home.value.ledger))
const movements=computed(()=>home.value.ledger.filter(r=>r.course_id===course.value))
let version=0,focus='',target='',resume=false
function clear(){
  loaded.value=false
  home.value=detail.value=null;report.value=-1;course.value=''
}
function reset(){
  version++;busy.value=false;clear();api.value=null;child.value=null;children.value=[]
  focus=target=code.value=templateId.value='';tab.value=0
}
onLoad(q=>{focus=q.binding || '';target=q.feedback || ''})
let cleanup
function releaseFile(){cleanup?.();cleanup=null}
onUnload(()=>{releaseFile();reset()})
onHide(()=>{resume=true;version++;busy.value=false;clear();children.value=[];child.value=null})
onShow(()=>{releaseFile();if(resume && api.value)refresh();resume=false})
function change(i){if(!busy.value && home.value){tab.value=i;detail.value=null;target='';error.value=''}}
async function run(task){
  if(busy.value)return
  const seq=++version
  busy.value=true;error.value=''
  const valid=()=>seq===version
  try{await task(valid)}
  catch(e){
    if(!valid())return
    if(e.code===401 && !api.value)error.value='微信登录失败，请重新点击微信登录。若仍失败，请联系学校核对微信登录配置。'
    else if(e.code===401){reset();error.value='登录失效，请重新微信登录'}
    else if(e.code===403){clear();children.value=[];child.value=null;target=focus='';error.value='绑定或内容已失效，请刷新'}
    else error.value=e.kind?'请求未确认，请刷新核对后再操作':e.message || '加载失败，请重试'
  }finally{if(valid())busy.value=false}
}
async function refreshData(valid){
  clear()
  child.value=null
  children.value=[]
  const {data}=await api.value.students()
  if(!valid())return
  children.value=data
  const selected=data.find(c=>c.id===focus)
  if(!selected && target){target='';error.value='提醒对应的绑定已失效'}
  child.value=selected || data[0] || null
  focus=child.value?.id || ''
  if(!focus){loaded.value=true;return}
  const result=await api.value.home(focus)
  if(!valid())return
  if(!result.data)throw new Error('未读取到学习动态，请重试')
  home.value=result.data
  loaded.value=true
  if(target){
    if(result.data.messages.some(m=>m.id===target))await read(target,valid)
    else {target='';error.value='反馈已撤回或不可见'}
  }
}
function refresh(){return run(refreshData)}
function switchChild(c){if(!busy.value && c){focus=c.id;target='';tab.value=0;code.value='';return refresh()}}
function login(){
  run(async valid=>{
    let credential
    // #ifdef MP-WEIXIN
    try{credential=await uni.login({provider:'weixin'})}
    catch{throw new Error('未能获取微信登录凭证，请稍后重试')}
    // #endif
    if(!valid())return
    if(!credential?.code)throw new Error('请使用微信小程序登录')
    const data=await loginParent(credential.code)
    if(!valid())return
    api.value=parentApi(data.token);templateId.value=data.template
    await refreshData(valid)
  })
}
function logout(){
  if(busy.value)return
  releaseFile()
  const previous=api.value
  reset();error.value=''
  const seq=version
  previous.logout().catch(()=>{if(seq===version)error.value='已退出本机，服务端注销未确认'})
}
const confirm=(title,content)=>new Promise(resolve=>uni.showModal({title,content,success:r=>resolve(r.confirm),fail:()=>resolve(false)}))
function bind(){
  run(async valid=>{
    const key=code.value.trim()
    const check=await api.value.bind(key,false)
    if(!valid() || !await confirm('确认绑定','核对孩子 '+check.data.name+'，仅监护人可绑定。') || !valid())return
    const result=await api.value.bind(key,true)
    if(!valid())return
    focus=result.data.id;code.value=target='';tab.value=0
    await refreshData(valid)
  })
}
function unbind(){
  const selected=child.value
  if(!selected || selected.id!==focus)return
  run(async valid=>{
    if(!await confirm('解除绑定','将无法继续查看 '+selected.name+' 的资料，重新绑定需新邀请码。') || !valid() || focus!==selected.id)return
    clear()
    await api.value.unbind(selected.id)
    if(!valid())return
    focus=target='';tab.value=0
    await refreshData(valid)
  })
}
async function read(id,valid){
  const result=await api.value.detail(focus,id)
  if(!valid())return
  detail.value=result.data;target=id
  const message=home.value.messages.find(m=>m.id===id)
  if(!message.read_at){
    await api.value.receipt(focus,id,'READ')
    if(valid())message.read_at=true
  }
}
function show(id){run(valid=>read(id,valid))}
function respond(action){
  run(async valid=>{
    const choice=action==='ACKNOWLEDGED'?'确认收到':'希望老师联系'
    if(!await confirm('提交回执','要提交“'+choice+'”吗？提交后无法修改。') || !valid())return
    await api.value.receipt(focus,target,action)
    if(valid())await refreshData(valid)
  })
}
function subscribe(){
  // #ifdef MP-WEIXIN
  run(async valid=>{
    const template=templateId.value
    const choice=await wx.requestSubscribeMessage({tmplIds:[template]})
    if(!valid())return
    if(choice[template]!=='accept'){error.value='未订阅，仍可在消息中心查看';return}
    await api.value.subscribe(focus,template)
    if(valid())uni.showToast({title:'已订阅下一次提醒'})
  })
  // #endif
}
function phone(phoneNumber){uni.makePhoneCall({phoneNumber})}
function copy(data){uni.setClipboardData({data})}
function file(save){
  run(async valid=>{
    const {data}=await api.value.file(focus,target)
    if(!valid())return
    const ext=attachmentType(data.name)
    // #ifdef MP-WEIXIN
    const fs=wx.getFileSystemManager()
    const path=wx.env.USER_DATA_PATH+'/family-'+Date.now()+'.'+ext
    fs.writeFileSync(path,data.content,'base64')
    releaseFile()
    const remove=()=>fs.unlink({filePath:path})
    cleanup=remove
    const fail=()=>{if(cleanup===remove)releaseFile();uni.showToast({title:'文件打开失败',icon:'none'})}
    if(save && wx.shareFileMessage)wx.shareFileMessage({filePath:path,fileName:data.name,fail})
    else if(ext==='pdf')wx.openDocument({filePath:path,fileType:'pdf',showMenu:save,fail})
    else wx.previewImage({urls:[path],fail})
    // #endif
    // #ifdef H5
    const link=document.createElement('a')
    link.href='data:'+(ext==='pdf'?'application/pdf':ext==='png'?'image/png':'image/jpeg')+';base64,'+data.content
    link.download=data.name;link.click()
    // #endif
  })
}
</script>
<style scoped>
.hero{background:linear-gradient(130deg,#0b4851,#14766f);color:white;border-radius:30rpx;padding:34rpx;margin-bottom:20rpx}
.kicker{color:#caf1df;font-size:26rpx}
.hero .section{font-size:44rpx;margin:12rpx 0}
.hero .wechat{margin-top:32rpx;background:white;color:#09595a;line-height:96rpx;font-size:32rpx;border-radius:22rpx;font-weight:600}
.hero .account{margin-bottom:-14rpx}
.switch,.utility{line-height:44px;font-size:28rpx}
.utility{margin:0;min-width:44px;padding:0 16rpx;background:transparent;color:white}
.utility + .utility{color:#d2f4ee}
.account .utility[disabled]{color:#c8e2e1;background:transparent}
.switch{font-weight:600}
.account picker,.account .kicker{flex:1}
.progress{text-align:center;padding:14rpx 0 26rpx}
.work .problem{color:#90401e;background:#fff0de}
.tabs{display:flex;padding:8rpx;background:#fff;border-radius:26rpx;gap:4rpx;margin:22rpx 0}
.tabs button{flex:1;background:transparent;font-size:29rpx;color:#49647a;padding:0;line-height:44px;border-radius:20rpx}
.tabs .active{background:#106a64;color:white;font-weight:600}
.unread{display:inline-block;vertical-align:middle;margin-left:6rpx;background:#b74421;color:white;font-size:22rpx;line-height:34rpx;min-width:34rpx;border-radius:18rpx}
.sheet .section{margin:0 0 18rpx}
.sheet .tag{flex:none}
.sheet .attention{background:#fff0df;color:#964710}
.sheet .subject{font-weight:600;min-width:0}
.dot{font-size:18rpx;color:#c24722}
.arrow{font-size:38rpx;line-height:1;color:#14766f}
.score{font-size:36rpx;font-weight:650;color:#09685d}
.score .caption{font-weight:400}
.line{padding:22rpx 0;border-top:1px solid #e6edf4;overflow-wrap:anywhere}
.line:last-child{padding-bottom:4rpx}
.body{white-space:pre-wrap;margin:24rpx 0;overflow-wrap:anywhere}
.binding .search{background:#f2f6fa;border:1px solid #dbe4ed}
.verify,.actions .link{background:#106a64;color:white;border-radius:20rpx;font-size:29rpx;line-height:46px}
.verify[disabled]{background:#e9f0f3;color:#546879}
.actions .link{flex:1}
.actions .link + .link{background:#e1f4f0;color:#09645d}
.work .danger{color:#ac3824;white-space:normal;overflow-wrap:anywhere}
.file{font-size:28rpx;line-height:1.6;padding:16rpx;white-space:normal;overflow-wrap:anywhere;color:#115951}
</style>
