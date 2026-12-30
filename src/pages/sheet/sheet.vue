<template>
  <view class="work">
    <view class="sheet">
      <view class="row"><text class="section">{{exam?.name || '答题卡回收'}}</text><button v-if="!review && !preview" class="link" :disabled="busy || picking" @click="load()">刷新状态</button></view>
      <view v-if="config?.recovery_deadline_at" class="caption">回收截止　{{deadline}}</view>
      <view v-if="busy || (notice && !review && !preview)" class="detail">{{busy ? progress : notice}}</view>
      <button v-if="done" class="link" @click="back">返回列表</button>
    </view>
    <template v-if="ready && card">
      <view v-if="!review && !preview" class="sheet">
        <view class="row"><text class="section">本人答题卡</text><text class="tag">共 {{card.page_count}} 页</text></view>
        <picker v-if="cards.length>1" :disabled="busy || !!picture" :range="cards" range-key="label" @change="switchCard">
          <view class="pick">{{card.label}} ▾</view>
        </picker>
        <picker v-if="tasks.length" :disabled="busy || !!picture" :range="tasks" range-key="label" @change="switchTask">
          <view class="pick">{{taskName}} ▾</view>
        </picker>
        <view class="caption">同一张卡的所有页请上传到同一任务。每页拍一张，保留四角和二维码，避免阴影或反光。</view>
        <view v-if="picture">
          <image class="original" mode="widthFix" :src="picture.path" @click="zoom"/>
          <view class="row">
            <button class="link" :disabled="busy" @click="picture=null">移除照片</button>
            <button class="primary upload" :disabled="busy" @click="upload">上传本页识别</button>
          </view>
        </view>
        <button v-else :class="pages.length ? 'link' : 'primary'" :disabled="busy || picking" @click="pick">{{pages.length?'继续添加卡页':'拍照或选择答题卡'}}</button>
        <view class="caption">上传后需逐页核对并确认交卷。</view>
      </view>
      <view v-if="task && !review && !preview && !picture" class="sheet">
        <view class="section">识别进度</view>
        <view v-if="pendingJobs" class="caption">等待处理 {{pendingJobs}} 张 · 已识别本卡 {{pages.length}} 页</view>
        <view v-else-if="!pages.length && !failures.length" class="caption">暂未识别出卡页</view>
        <view v-for="job in failures" :key="job.job_id" class="line">
          <text class="warning">识别失败 · {{job.error_code || '请检查清晰度'}}</text>
          <view class="row">
            <button class="link" :disabled="busy" @click="retry(job)">重试识别</button>
            <button class="link" :disabled="busy" @click="discard(job,true)">丢弃失败照片</button>
          </view>
        </view>
        <view v-for="p in pages" :key="p.page_id" class="line">
          <view class="row">
            <text>第 {{p.page_no}} 页</text><text class="tag">{{p.status==='DETECTED'?'待核对':p.status==='APPLIED'?'已合并':'已核对'}}</text>
          </view>
          <view v-if="ctx.can('sheet:review')" class="row">
            <button class="link" :disabled="busy" @click="openPage(p)">{{p.status==='DETECTED'?'核对本页':'查看本页'}}</button>
            <button v-if="p.status!=='APPLIED'" class="link" :disabled="busy" @click="discard(p,false)">丢弃本页</button>
          </view>
        </view>
        <view v-if="check.reason" class="warning">{{check.reason}}</view>
        <view v-if="!maySubmit" class="caption">当前无自主核对或交卷权限，请联系老师。</view>
        <button v-if="pendingJobs" class="link" :disabled="busy" @click="load()">刷新识别进度</button>
        <button v-if="maySubmit" class="primary" :disabled="busy || !!check.reason || !!picture" @click="prepare">预览交卷内容</button>
      </view>
      <SheetReview v-if="review" :key="review.page.page_id" :page="review.page" :image="review.image" :busy="busy" @close="review=null" @confirm="confirmReview"/>
      <view v-if="preview" class="sheet">
        <view class="section">交卷预览 · {{preview.total}} 个小问</view>
        <view v-for="change in changes" :key="change.part" class="line row">
          <text>{{change.label}}</text><text>{{change.text}}</text>
        </view>
        <view v-if="!changes.length" class="caption">没有新增答案，请核对已合并的卡页。</view>
        <button class="link" :disabled="busy" @click="preview=null">返回核对卡页</button>
        <button class="primary" :disabled="busy || !!picture" @click="submit">确认答题卡交卷</button>
      </view>
    </template>
    <view v-if="task && ready && !review && !preview" class="sheet">
      <button class="link" :disabled="busy || !!picture" @click="resetTask">另建识别任务</button>
    </view>
  </view>
</template>
<script setup>
import {releaseImage} from '../../utils/answerImages.js'
import {computed,ref,shallowRef,watch} from 'vue'
import {onLoad,onShow,onHide,onUnload,onBackPress} from '@dcloudio/uni-app'
import {workspace,writeError,list} from '../../utils/work.js'
import {session} from '../../utils/session.js'
import {examTypes,exams} from '../../api/study.js'
import {choosePicture} from '../../api/photo.js'
import {canSheet,submittedSheet,sheetOpen,closed,ownPage,readiness,key,choiceLabel,selected,
  configFor,cardsFor,scansFor,taskFor,createScan,sendPage,retryJob,discardJob,discardPage,
  pageImage,reviewPage,previewSheet,applySheet} from '../../api/sheet.js'
import SheetReview from '../../components/SheetReview.vue'

const ctx=shallowRef(),exam=ref(),config=ref(),cards=ref([]),card=ref(),tasks=ref([]),task=ref()
const ready=ref(false),busy=ref(false),picking=ref(false),done=ref(false),notice=ref(''),progress=ref('')
const picture=ref(null),review=ref(null),preview=ref(null)
watch(review,(_,old)=>releaseImage(old?.image),{flush:'sync'})
const deadline=computed(()=>config.value.recovery_deadline_at.replace('T',' ').replace('+08:00','（北京时间）'))
const taskName=computed(()=>tasks.value.find(t=>t.task_id===task.value?.task_id)?.label || '新任务')
const pages=computed(()=>task.value?.pages.filter(p=>p.status!=='DISCARDED' && ownPage(p,card.value)) || [])
const pendingJobs=computed(()=>task.value?.jobs.filter(j=>['RUNNING','QUEUED'].includes(j.status)).length || 0)
const failures=computed(()=>task.value?.jobs.filter(j=>j.status==='FAILED') || [])
const check=computed(()=>readiness(task.value,card.value))
const maySubmit=computed(()=>ctx.value?.can('sheet:review') && ctx.value.can('sheet:apply'))
const changes=computed(()=>preview.value.changes.map((row,i)=>{
  const c=pages.value.flatMap(p=>p.candidates || []).find(c=>!c.continuation &&
    [c.part_id,...(c.merged_parts || [])].some(id=>c.question_id+':'+id===row.part))
  const text=c?.bubbles?selected(c,row.after).map(v=>choiceLabel(c,v)).join('、') || '未填涂':'手写区域'
  return {part:row.part,label:c?.label || '小问 '+(i+1),text}
}))
let owner,feature,examId,taskId,cardId,createKey=key(),lastApply,disposed=false,hidden=false,resume=false
const active=()=>!disposed && !hidden && owner && session()===owner
onLoad(q=>{owner=session();feature=q.feature;examId=String(q.exam)})
onShow(()=>{
  hidden=false
  if(busy.value)resume=true
  else load()
})
onHide(()=>{hidden=true;ready.value=false})
onUnload(()=>{disposed=true;picture.value=review.value=preview.value=null})
onBackPress(()=>busy.value || picking.value)
function back(){uni.navigateBack()}
function zoom(){uni.previewImage({urls:[picture.value.path]})}
function switchCard(e){
  cardId=cards.value[e.detail.value].card_id
  load()
}
function switchTask(e){
  taskId=tasks.value[e.detail.value].task_id
  createKey=key()
  load()
}
function resetTask(){
  taskId=''
  createKey=key()
  load('新任务将在上传时创建，旧任务仍可从列表选择')
}
async function load(reason=''){
  if(busy.value || !active())return
  ready.value=done.value=false
  resume=false
  busy.value=true
  progress.value='正在核对回收状态…'
  review.value=preview.value=null
  notice.value=reason
  try{
    if(!['exams','homework'].includes(feature))throw new Error('请从本人考试或作业进入')
    const scope=await workspace(owner,'ROLE_STUDENT',feature)
    const row=(await exams(scope)).find(r=>String(r.id)===examId && examTypes[feature].includes(r.exam_type))
    if(!row || !active())throw new Error('场次或账号已变化')
    ctx.value=scope
    exam.value=row
    if(submittedSheet(row)){
      done.value=true
      picture.value=null
      notice.value='已核对答题卡交卷成功'
      return
    }
    if(!canSheet(scope,row))throw new Error('当前场次不允许本人回收答题卡')
    config.value=await configFor(scope,examId)
    if(config.value?.enabled!==true)throw new Error('老师尚未开启答题卡回收')
    if(!sheetOpen(row,config.value))throw new Error('不在回收时间内，请核对开始和截止时间')
    cards.value=list(await cardsFor(scope,examId)).filter(c=>c.student===scope.account)
      .map(c=>({...c,label:'卡号 '+c.card_id+' · '+c.page_count+' 页'}))
    if(!cards.value.length)throw new Error('暂未分配本人答题卡，请联系老师')
    tasks.value=list(await scansFor(scope,examId)).filter(t=>t.uploader===scope.account && !closed(t))
      .map((t,i)=>({...t,label:'任务 '+(i+1)+' · '+t.created_at}))
    if(taskId===undefined)taskId=tasks.value[0]?.task_id || ''
    if(taskId && !tasks.value.some(t=>t.task_id===taskId)){
      taskId=''
      createKey=key()
      picture.value=null
      throw new Error('原任务已不可用，请刷新后重新选择')
    }
    task.value=taskId?await taskFor(scope,taskId):null
    const detected=task.value?.pages.find(p=>p.student===scope.account && p.status!=='DISCARDED')
    card.value=cards.value.find(c=>c.card_id===(detected?.card_id || cardId)) || cards.value[0]
    if(!active() || closed(task.value) || !canSheet(scope,row))throw new Error('回收状态变化，请刷新')
    ready.value=true
  }catch(e){notice.value=e.message}
  finally{
    busy.value=false
    if(resume && active())load(reason)
  }
}
function guard(){
  if(!active() || !ready.value || !canSheet(ctx.value,exam.value) || !sheetOpen(exam.value,config.value))
    throw new Error('回收时间或身份变化，请刷新')
}
async function pick(){
  if(picking.value || busy.value)return
  picking.value=true
  try{
    guard()
    const file=await choosePicture(true)
    if(file && !disposed && session()===owner){
      picture.value=file
      review.value=preview.value=null
    }
  }catch(e){notice.value=e.message}
  finally{picking.value=false}
}
const confirm=content=>new Promise(resolve=>uni.showModal({title:'请确认',content,success:r=>resolve(r.confirm),fail:()=>resolve(false)}))
async function perform(action,success,question){
  if(busy.value || picking.value || !ready.value)return
  busy.value=true
  progress.value='正在核对身份…'
  let reason=success
  try{
    if(question && !await confirm(question))return
    guard()
    if(!await ctx.value.revalidate())throw new Error('权限变化，请刷新')
    guard()
    progress.value='正在处理，请稍候…'
    uni.pageScrollTo({scrollTop:0,duration:0})
    await action()
    if(!success)return
  }catch(e){reason=e.code===409?'版本已变化，请重新核对':writeError(e)}
  finally{
    busy.value=false
    if(resume && active())load(reason)
  }
  await load(reason)
  uni.pageScrollTo({scrollTop:0,duration:0})
}
function upload(){
  if(!picture.value)return
  perform(async()=>{
    if(!taskId)taskId=await createScan(ctx.value,examId,createKey)
    guard()
    progress.value='正在上传卡页…'
    await sendPage(ctx.value,taskId,picture.value)
    picture.value=null
  },'照片已接收，尚未交卷。')
}
function retry(job){perform(()=>retryJob(ctx.value,job),'已请求重新识别')}
function discard(item,job){
  perform(()=>job?discardJob(ctx.value,item):discardPage(ctx.value,item),'请核对剩余卡页','确认丢弃所选'+(job?'失败照片':'第 '+item.page_no+' 页')+'？')
}
function openPage(page){
  perform(async()=>{
    const image=await pageImage(ctx.value,page)
    try{guard()}catch(e){releaseImage(image);throw e}
    preview.value=null
    review.value={image,page}
    uni.pageScrollTo({scrollTop:0,duration:0})
  })
}
function confirmReview(edits){
  const page=review.value.page
  perform(()=>reviewPage(ctx.value,page,edits),'已完成本页核对，请检查剩余页')
}
function prepare(){
  if(check.value.reason || !maySubmit.value || picture.value)return
  perform(async()=>{
    const data=await previewSheet(ctx.value,task.value,card.value)
    guard()
    preview.value=data
    uni.pageScrollTo({scrollTop:0,duration:0})
  })
}
function submit(){
  if(!preview.value || picture.value || !maySubmit.value)return
  perform(async()=>{
    const data=preview.value
    if(!ctx.value.can('sheet:review') || data.task!==taskId || data.card!==card.value.card_id)throw new Error('请重新预览')
    const payload=JSON.stringify([data.task,data.card,data.parts,data.confirmation_hash])
    if(lastApply?.payload!==payload)lastApply={payload,token:key()}
    await applySheet(ctx.value,data,lastApply.token)
  },'尚未查到已交记录，请刷新核对后再操作','确认提交「'+exam.value.name+'」的完整答题卡？提交后不能自行修改。')
}
</script>
<style scoped>
.primary{margin:20rpx 0;background:#175ac5;color:white;font-size:30rpx;border-radius:18rpx}
.primary.upload{margin:0;padding:0 30rpx}
.sheet .section{margin:8rpx 0 14rpx}
.sheet .warning{color:#94500c;background:#fff5e4;padding:14rpx 18rpx;border-radius:14rpx}
.primary[disabled]{background:#eaf0f7;color:#526583}
.original{width:100%;margin-top:20rpx}
.line{padding:16rpx 0;margin-top:8rpx;border-top:1px solid #e4ebf5}
.sheet .pick{margin:16rpx 0}
.sheet .caption{line-height:1.7}
</style>
