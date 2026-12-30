<template>
  <view class="work">
    <PageState v-if="state" :state="state" :message="message" @retry="load()"/>
    <PageState v-else-if="!permitted" state="forbidden"/>
    <GradingRoster v-else-if="!history" :ctx="ctx" :exam="exam" :groups="groups" @refresh="load()"/>
    <MarkPaper v-else-if="model && copy" :ctx="ctx" :exam="exam" :group="group" :copy="copy" :model="model"
      :can-regrade="canRegrade" :regrading="regrading" @regrade="regrading=true"
      :reason="reason" :busy="busy" :notice="notice" @save="save" @select="choose" @back="back"/>
    <button v-if="history && state==='error'" class="link" @click="back">返回收卷名单</button>
  </view>
</template>
<script>
// 仅在当前登录中保留未交分数和评语。不缓存姓名、题面、答卷或照片。
const drafts=new WeakMap()
</script>
<script setup>
import {ref,shallowRef,computed,provide} from 'vue'
import {onLoad,onShow,onHide,onUnload,onBackPress} from '@dcloudio/uni-app'
import {session} from '../../utils/session.js'
import {workspace,writeError} from '../../utils/work.js'
import {imageSource} from '../../api/attempt.js'
import {releaseImage} from '../../utils/answerImages.js'
import {key} from '../../api/sheet.js'
import {marked,roster,findCopy,canCollect,lockReason,canSelect,selectCopy,modeNames,chosen,
  readCopy,gradeBody,sendGrade,verified,cardImage,changed} from '../../api/grading.js'
import GradingRoster from '../../components/GradingRoster.vue'
import MarkPaper from '../../components/MarkPaper.vue'
import PageState from '../../components/PageState.vue'

const ctx=shallowRef(),exam=ref(),groups=ref([]),group=ref(),copy=ref(),model=ref(),history=ref('')
const state=ref('loading'),message=ref(''),notice=ref(''),busy=ref(false)
const permitted=computed(()=>ctx.value?.accessible && exam.value && canCollect(ctx.value,exam.value) &&
  (!history.value || ctx.value.can('exam:answers')))
const regrading=ref(false)
const canRegrade=computed(()=>marked(copy.value) && !regrading.value && !model.value?.purged && model.value?.visible &&
  ctx.value.can('question:read') && !lockReason(ctx.value,exam.value,copy.value,true))
const reason=computed(()=>!copy.value?'':model.value?.purged?'此答卷已清理':lockReason(ctx.value,exam.value,copy.value,regrading.value) ||
  (!model.value?.visible?'评分尚未开放':!ctx.value.can('question:read')?'无权读取答题图片，不能批改':''))
let owner,examId,disposed=false,hidden=false,seq=0,pending,attempt
const active=()=>!disposed && !hidden && owner && session()===owner
const images=new Map()
provide('examImage',(asset,scope)=>{
  if(!active() || !permitted.value)return Promise.reject(new Error('请重新核对身份'))
  const name=scope+':'+asset
  if(!images.has(name)){
    const request=scope==='CARD_PAGE'?cardImage(ctx.value,history.value,asset):imageSource(ctx.value,history.value,asset,scope)
    images.set(name,request)
    request.catch(()=>{if(images.get(name)===request)images.delete(name)})
  }
  return images.get(name)
})
function clearImages(){
  for(const url of images.values())url.then(releaseImage,()=>{})
  images.clear()
}
onLoad(q=>{owner=session();examId=String(q.exam);history.value=String(q.history || '')})
onShow(()=>{hidden=false;if(!busy.value)load()})
onHide(()=>{remember();hidden=true;seq++;state.value='loading';clearImages()})
onUnload(()=>{remember();disposed=true;seq++;clearImages()})
onBackPress(()=>busy.value)
function back(){
  if(busy.value)return
  if(getCurrentPages().length>1)uni.navigateBack()
  else uni.redirectTo({url:'/pages/mark/mark?exam='+encodeURIComponent(examId)})
}
function remember(){
  if(!owner || session()!==owner || !history.value || !model.value || !permitted.value || reason.value)return
  const edits=[]
  for(const q of model.value.items)for(const p of q.parts){
    if(p.fields && changed(p))edits.push({q:q.question_id,k:p.part_id,values:p.fields.map(f=>f.value),feedback:p.feedback})
  }
  if(!drafts.has(owner))drafts.set(owner,new Map())
  const store=drafts.get(owner)
  if(edits.length)store.set(history.value,{version:model.value.version,edits})
  else store.delete(history.value)
}
function restore(){
  const draft=drafts.get(owner)?.get(history.value)
  if(!draft)return
  if(draft.version!==model.value.version || reason.value){
    drafts.get(owner).delete(history.value)
    if(!notice.value)notice.value='服务端版本变化，当前显示最新评分'
    return
  }
  for(const edit of draft.edits){
    const p=model.value.items.find(q=>q.question_id===edit.q)?.parts.find(p=>p.part_id===edit.k)
    if(!p?.fields || p.fields.length!==edit.values.length || p.zero)continue
    p.feedback=edit.feedback
    p.fields.forEach((f,i)=>{f.value=edit.values[i]})
  }
  if(!notice.value)notice.value='已恢复本次登录的未提交评分'
}
async function load(){
  if(busy.value || disposed || hidden)return
  const run=++seq
  state.value='loading'
  message.value=''
  clearImages()
  regrading.value=false
  model.value=copy.value=undefined
  try{
    if(!active() || (owner.role && owner.role!=='ROLE_TEACHER'))throw Object.assign(new Error('请使用教师身份进入'),{code:403})
    const scope=await workspace(owner,'ROLE_TEACHER','teaching')
    if(!scope.can('exam:collect'))throw Object.assign(new Error('当前无收卷权限'),{code:403})
    const data=await roster(scope,examId)
    if(run!==seq || !active())return
    let result,target
    if(history.value){
      target=findCopy(data,history.value)
      if(!scope.can('exam:answers') || [data.exam.grading_mode,target.copy.grading_mode].includes('ASSIGNED'))
        throw Object.assign(new Error('当前无整卷查看权限'),{code:403})
      result=await readCopy(scope,target.copy)
    }
    if(run!==seq || !active())return
    ctx.value=scope
    exam.value=data.exam
    groups.value=data.groups
    if(target){
      copy.value=target.copy
      group.value=target.group
      model.value=result
      notice.value=''
      if(pending){
        const ok=pending.sent && !pending.rejected && (pending.body?verified(copy.value,result,pending.body):chosen(copy.value))
        if(ok){
          notice.value=pending.body?(pending.body.finalize?(result.reviewPending?'复核草稿已保存，重新返卷后生效':'已核对评分结果'):'已核对整卷暂存结果'):'已核对计分答卷'
          drafts.get(owner)?.delete(history.value)
          attempt=null
        }else notice.value=pending.error || '尚未核对到提交结果，请核对当前答卷'
        pending=null
      }
      restore()
    }
    state.value=''
  }catch(e){
    if(run!==seq)return
    state.value=e.code===403?'forbidden':'error'
    message.value=e.code===409?'答卷状态已变化，请返回刷新':e.message
  }
}
const confirm=(title,content)=>new Promise(resolve=>uni.showModal({title,content,success:r=>resolve(r.confirm),fail:()=>resolve(false)}))
async function perform(body){
  if(busy.value || !active() || !permitted.value || state.value)return
  const row=copy.value
  const selecting=!body
  if(selecting?!canSelect(ctx.value,exam.value,group.value,row):!!reason.value)return
  busy.value=true
  let reload=false
  try{
    const title=selecting?'切换计分答卷':!body.finalize?'暂存整卷评分':body.regrade?'确认重新批改':'确认完成批改'
    const who=group.value.name+'（'+group.value.student+'）'
    const text=selecting?'将'+who+'的计分答卷从'+modeNames[group.value.current.answer_mode]+'切换为'+modeNames[row.answer_mode]+'，可能改变成绩和错题记录。':
      who+' · '+modeNames[row.answer_mode]+(!body.finalize?'，仅保存草稿，暂不提交成绩。':body.regrade?
        '，原总分 '+row.total_score+' 分。确认提交修改并记录改分明细？':'，确认提交全部评分和评语？')
    if(!await confirm(title,text))return
    remember()
    reload=true
    pending={body}
    if(!active() || !await ctx.value.revalidate() || !active())throw new Error('身份或权限变化，请重新进入')
    const data=await roster(ctx.value,examId)
    const fresh=findCopy(data,history.value)
    if(!active() || fresh.copy.student!==row.student || fresh.copy.answer_mode!==row.answer_mode ||
      fresh.copy.row_version!==row.row_version || fresh.group.current?.history_id!==group.value.current?.history_id)
      throw new Error('答卷已变化，请核对最新记录')
    if(selecting){
      pending.sent=true
      await selectCopy(ctx.value,data.exam,fresh.group,fresh.copy)
    }
    else{
      if(lockReason(ctx.value,data.exam,fresh.copy,body.regrade===true) || !ctx.value.can('question:read'))throw new Error('评分权限或场次已变化')
      const payload=JSON.stringify(body)
      if(attempt?.payload!==payload)attempt={payload,key:key()}
      pending.sent=true
      await sendGrade(ctx.value,fresh.copy,body,attempt.key)
    }
  }catch(e){
    if(pending){
      pending.rejected=e.code>=400 && e.code<500
      pending.error=e.code===409?'版本冲突，请核对最新评分':writeError(e)
    }
  }finally{
    busy.value=false
    if(active() && (reload || state.value))await load()
    if(active() && reload)uni.pageScrollTo({scrollTop:0,duration:0})
  }
}
function save(finalize){
  try{
    const body=gradeBody(model.value,finalize)
    if(regrading.value){
      body.regrade=true
      body.change_reason=model.value.changeReason?.trim() || ''
    }
    perform(body)
  }
  catch(e){uni.showModal({title:'请检查评分',content:e.message,showCancel:false})}
}
function choose(){perform(null)}
</script>
