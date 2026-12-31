<template>
  <view class="row actions">
    <button v-if="ctx.can('analysis:students') && ctx.can('analysis:read')" class="link" :class="{ active: panel==='analysis' }" :disabled="busy" @click="show('analysis')">学情</button>
    <button v-if="student.id && ctx.can('user:read')" class="link" :class="{ active: panel==='follow' }" :disabled="busy" @click="show('follow')">跟进记录</button>
    <button v-if="!ctx.manager && ctx.can('attendance:makeup') && ctx.can('attendance:detail') && ctx.can('attendance:read')" class="link" :class="{ active: panel==='makeup' }" :disabled="busy" @click="show('makeup')">补课签到</button>
  </view>
  <view v-if="canInvite" class="actions">
    <button v-if="panel!=='invite'" class="link" :disabled="busy" @click="show('invite')">签发家长邀请码</button>
    <view v-else class="detail">
      <view class="invite-title">{{student.real_name}}（{{student.account}}）</view>
      <template v-if="!notice">
        <view>请先核验监护人身份。邀请码仅限当面交付，15 分钟内有效。</view>
        <view class="row invite-buttons">
          <button class="link" @click="show('')">取消</button>
          <button class="link active" @click="confirmInvite()">确认签发</button>
        </view>
      </template>
      <template v-else>
        <view>{{notice}}</view>
        <text v-if="code" class="invite-code" selectable user-select>{{code}}</text>
        <button v-if="!busy" class="link" @click="show('')">关闭</button>
      </template>
    </view>
  </view>
  <AnalysisSummary v-if="panel==='analysis'" :ctx="ctx" :student="student.account"/>
  <template v-else-if="panel==='follow' || panel==='makeup'">
    <view v-if="notice" class="detail">{{notice}}</view>
    <PageState v-if="state" :state="state" :message="message" @retry="load"/>
    <template v-else-if="panel==='follow'">
      <view v-if="!records.length" class="caption">暂无跟进记录</view>
      <view v-for="r in records" :key="r.id" class="entry">
        <view class="caption">{{people[r.contact_person] || r.contact_person}} · {{methods[r.contact_method] || r.contact_method}}</view>
        <view>{{r.content}}</view>
        <image v-for="(img,i) in r.images" :key="i" class="photo" :src="img" mode="widthFix" @click="preview(img)"/>
      </view>
      <template v-if="ctx.can('user:follow')">
        <view class="section">新增内部记录</view>
        <view class="row">
          <picker :disabled="busy" :range="personNames" @change="person=persons[$event.detail.value]"><view class="pick">{{people[person]}} ▾</view></picker>
          <picker :disabled="busy" :range="methodNames" @change="method=channels[$event.detail.value]"><view class="pick">{{methods[method]}} ▾</view></picker>
        </view>
        <textarea class="entry" :disabled="busy" v-model="content" auto-height maxlength="2000" placeholder="记录沟通内容与下一步安排"/>
        <image v-if="photo" :src="photo" class="photo" mode="widthFix" @click="preview(photo)"/>
        <view class="row">
          <button class="link" :disabled="busy" @click="choose">{{photo?'更换照片':'拍照或选图'}}</button>
          <button class="link" v-if="photo" :disabled="busy" @click="photo=''">移除</button>
          <button class="link" :disabled="busy || !content.trim() || followUnknown" @click="send">保存记录</button>
        </view>
        <button v-if="followUnknown" class="link" :disabled="busy" @click="verifyFollow">重新核对跟进记录</button>
      </template>
    </template>
    <template v-else>
      <view v-if="!records.length" class="caption">没有可补课的缺勤或请假记录</view>
      <template v-else>
        <picker :disabled="busy" :range="records" range-key="label" @change="select(records[$event.detail.value])">
          <view class="pick">{{record?.label || '选择原考勤单'}} ▾</view>
        </picker>
        <template v-if="record">
          <picker :disabled="busy" mode="date" :value="day" :end="today()" @change="changeDay($event.detail.value)">
            <view class="pick">目标日期　{{day}} ▾</view>
          </picker>
          <PageState v-if="options.state.value" :state="options.state.value" :message="options.message.value" @retry="lookup"/>
          <template v-else-if="source">
            <view class="caption">原课节　{{source.attendance_date}} · {{label(source)}}</view>
            <picker :disabled="busy || !targets.length" :range="targets" range-key="label" @change="target=targets[$event.detail.value]">
              <view class="pick">{{target?.label || (targets.length?'选择其他班级的考勤单':'当天暂无其他班级考勤单')}} ▾</view>
            </picker>
            <input class="entry" :disabled="busy" v-model="remark" placeholder="补课备注（选填）"/>
            <button class="link" :disabled="busy || !target || uncertain" @click="confirm">确认补课签到</button>
          </template>
        </template>
      </template>
    </template>
    <button class="link" :disabled="busy" @click="load">刷新记录</button>
  </template>
</template>
<script setup>
import {computed,ref,inject} from 'vue'
import {today} from '../utils/calendar.js'
import {statuses} from '../api/attendance.js'
import {useTask,writeError} from '../utils/work.js'
import {methods,people,follows,addFollow,missed,makeupChoices,makeup,confirmedMakeup,photoPattern} from '../api/teaching.js'
import AnalysisSummary from './AnalysisSummary.vue'
import PageState from './PageState.vue'
import {portalEnabled,issueInvite} from '../api/parentPortal.js'
const {ctx,student,groups}=defineProps({ctx:Object,student:Object,groups:Array})
const panel=ref(''),records=ref([]),notice=ref(''),busy=ref(false),uncertain=ref(false)
const code=ref('')
const canInvite=computed(()=>portalEnabled && ctx.manager && ctx.can('user:read') && !!student.id)
async function confirmInvite(){
  if(!canInvite.value || busy.value || panel.value!=='invite' || notice.value)return
  busy.value=true
  notice.value='正在签发邀请码…'
  try{
    const invitation=await issueInvite(ctx,student.id)
    if(typeof invitation?.code!=='string' || !/^[a-zA-Z0-9_-]{24}$/.test(invitation.code)){
      notice.value='签发结果未确认，请联系管理员核对，勿重复签发。'
      return
    }
    code.value=invitation.code
    notice.value='已签发，15 分钟内仅可使用一次。请勿转发到群聊。'
  }catch(e){notice.value=writeError(e) || '未能确认签发结果，请联系管理员核对。'}
  finally{busy.value=false}
}
const {state,message,run}=useTask(),options=useTask()
const person=ref('PARENT'),method=ref('WECHAT'),content=ref(''),photo=ref('')
const persons=Object.keys(people),channels=Object.keys(methods),personNames=Object.values(people),methodNames=Object.values(methods)
const record=ref(),source=ref(),day=ref(today()),target=ref(),targets=ref([]),remark=ref('')
const label=a=>(groups.find(g=>g.id===a.class_id)?.class_name || '班级 #'+a.class_id)+' · 课节 #'+a.class_course_id+' · 单号 '+a.id
function show(name){
  if(busy.value || (name==='invite' && (!canInvite.value || panel.value==='invite')))return
  code.value=''
  panel.value=panel.value===name?'':name
  notice.value=''
  if(['follow','makeup'].includes(panel.value))load()
}
function load(){
  record.value=null
  if(panel.value==='follow')return run(()=>follows(ctx,student.id),v=>{records.value=v})
  return run(()=>missed(ctx,student.account),v=>{
    records.value=v.map(r=>({...r,label:statuses[r.status]+' · 原单 #'+r.attendance_id}))
    uncertain.value=false
  })
}
function select(r){record.value=r;remark.value='';lookup()}
function changeDay(value){day.value=value;lookup()}
function lookup(){
  source.value=target.value=null
  options.run(()=>makeupChoices(ctx,record.value,day.value),v=>{
    source.value=v.source
    targets.value=v.targets.map(t=>({...t,label:label(t)}))
  })
}
function confirm(){
  if(busy.value || !target.value)return
  busy.value=true
  uni.showModal({title:'核对跨班补课',content:[student.real_name,student.account,source.value.attendance_date+' '+label(source.value),'补至 '+day.value+' '+target.value.label].join('\n'),
    success:async result=>{
      if(!result.confirm){busy.value=false;return}
      notice.value='正在核对补课结果'
      uncertain.value=true
      try{
        try{await makeup(ctx,record.value,source.value,target.value,remark.value)}
        catch(e){notice.value=writeError(e)}
        if(await confirmedMakeup(ctx,record.value,target.value))notice.value='已核对补课签到'
        else notice.value='未确认补课成功，请核对原单与目标考勤明细'
        await load()
      }catch{notice.value='结果未确认，请刷新核对后再操作'}
      finally{busy.value=false}
    },fail:()=>{busy.value=false}})
}
const openPicker=inject('openPicker')
function preview(url){openPicker(complete=>uni.previewImage({urls:[url],complete}))}
function choose(){
  openPicker(complete=>uni.chooseImage({complete,count:1,sizeType:['compressed'],sourceType:['camera','album'],success:async res=>{
    busy.value=true
    try{
      const path=res.tempFilePaths[0]
      let data
      // #ifdef H5
      data=await new Promise((resolve,reject)=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(reader.result)
        reader.onerror=reject
        reader.readAsDataURL(res.tempFiles[0])
      })
      // #endif
      // #ifdef MP-WEIXIN
      data=await new Promise((resolve,reject)=>uni.getFileSystemManager().readFile({
        filePath:path,encoding:'base64',success:r=>resolve('data:image/'+(r.data.startsWith('iVBOR')?'png':'jpeg')+';base64,'+r.data),fail:reject
      }))
      // #endif
      if(!photoPattern.test(data) || data.length>1000000)throw new Error()
      photo.value=data;notice.value=''
    }catch{notice.value='读取失败，请重新选择小于 730 KB 的 JPG 或 PNG 图片'}
    finally{busy.value=false}
  }}))
}
let prior
const followUnknown=ref(false)
async function verifyFollow(){
  busy.value=true
  try{
    const latest=await follows(ctx,student.id)
    const match=latest.find(r=>!prior.has(r.id) && r.content===content.value.trim() && r.contact_person===person.value &&
      r.contact_method===method.value && (r.images[0] || '')===photo.value)
    records.value=latest
    if(match){content.value=photo.value='';notice.value='已核对保存的记录'}
    else notice.value='未查到相同的新记录，请核对后再提交'
    followUnknown.value=false
  }catch{notice.value='保存结果未知，请重新核对'}
  finally{busy.value=false}
}
async function send(){
  if(busy.value || followUnknown.value)return
  prior=new Set(records.value.map(r=>r.id))
  busy.value=followUnknown.value=true
  try{await addFollow(ctx,student.id,person.value,method.value,content.value,photo.value)}
  catch(e){notice.value=writeError(e)}
  await verifyFollow()
}
</script>
<style scoped>
.invite-title{font-weight:600;margin-bottom:8rpx}
.invite-buttons{margin-top:16rpx}
.invite-code{display:block;margin:16rpx 0;word-break:break-all;font-family:monospace;font-weight:600}
.entry{box-sizing:border-box;width:100%;min-height:84rpx;padding:16rpx;background:#f2f6fb;border-radius:16rpx;margin:12rpx 0;white-space:pre-wrap}
.photo{display:block;width:220rpx;margin-top:14rpx}
.actions { flex-wrap: wrap; margin: 16rpx 0; }
.actions .link { flex: 1; background: #f0f5fc; border-radius: 16rpx; color: #395779; }
.actions .link.active { background: #175ac5; color: white; font-weight: 600; }
</style>
