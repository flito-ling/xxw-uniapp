<template>
  <view class="sheet">
    <view class="row">
      <view><text class="name">{{group.name}}</text><text class="tag">{{modeNames[copy.answer_mode]}}</text></view>
      <button class="link back" :disabled="busy" @click="emit('back')">返回收卷名单</button>
    </view>
    <view class="caption">{{group.student}} · {{exam.name}}</view>
    <view v-if="reason && (!marked(copy) || model.purged)" class="detail">{{reason}}</view>
    <button v-if="canSelect(ctx,exam,group,copy)" class="link use" :disabled="busy" @click="emit('select')">选用这份答卷计分</button>
    <view v-if="marked(copy) && copy.total_score!=null" class="result">已批改　{{copy.total_score}} 分</view>
    <view v-if="model.reviewPending" class="warning">当前为复核草稿，正式成绩在重新返卷后更新。</view>
    <button v-if="canRegrade" class="link use" :disabled="busy" @click="emit('regrade')">重新批改</button>
    <view v-if="regrading">
      <view class="caption">改分将记录原分、新分、修改人和时间。复核中的修改须等返卷后生效。</view>
      <textarea auto-height class="feedback" maxlength="500" placeholder="改分原因（选填）" :disabled="busy"
        :value="model.changeReason" @input="model.changeReason=$event.detail.value"/>
    </view>
    <view v-if="notice && !edited" class="notice">{{notice}}</view>
  </view>
  <view v-if="!reason" class="bar row">
    <text>已评 {{done}} / {{fields.length}} 项</text>
    <text>小计 {{total}} / {{maximum}} 分</text>
  </view>
  <view v-if="model.photo || showCard" class="sheet">
    <view class="row">
      <text class="name">{{model.photo?'整卷照片':'答题卡原图'}}</text>
      <button v-if="showCard" class="link" @click="toggleCard">{{showPages?'收起原图':'查看原图'}}</button>
      <text v-else class="caption">共 {{model.images.length}} 页</text>
    </view>
    <view v-if="imageError" class="warning">{{imageError}}</view>
    <template v-if="model.photo || showPages">
      <view v-if="pages.length>1" class="row">
        <button class="link" :disabled="!page" @click="page--">上一页</button>
        <text class="caption">第 {{page+1}} / {{pages.length}} 页</text>
        <button class="link" :disabled="page>=pages.length-1" @click="page++">下一页</button>
      </view>
      <AnswerImage v-if="pages[page]" :key="pages[page]" :asset="pages[page]" :scope="model.photo?'ANSWER':'CARD_PAGE'" :strokes="model.ink[pages[page]]"/>
    </template>
  </view>
  <view class="sheet">
    <view class="row">
      <text class="name">第 {{current.no}} 题</text>
      <text class="caption">{{current.section}}</text>
      <picker v-if="model.items.length>1" :range="numbers" :value="index" :disabled="busy" @change="jump(Number($event.detail.value))">
        <view class="pick">跳题 {{index+1}} / {{model.items.length}} ▾</view>
      </picker>
    </view>
    <ExamBlocks v-if="index===0" :blocks="model.instructions"/>
    <view v-for="p in current.parts" :key="current.question_id+':'+p.part_id" class="part">
      <view v-if="p.label" class="label">{{p.label}}</view>
      <ExamBlocks :blocks="p.blocks"/>
      <template v-if="p.response">
        <view v-if="p.source==='SCAN'" class="caption">答题卡识别结果</view>
        <AnswerField v-if="!model.photo" teacher :response="p.response" :answer="p.answer" locked :annotations="p.annotations"
          :solution="model.visible?p.solution:null" :grade="reason?gradeFor(p):null" :max="maxFor(p)"/>
        <view v-else-if="model.visible && p.solution" class="detail">
          <text>参考答案　{{reference(p)}}</text>
          <ExamBlocks :blocks="p.solution.answer?.blocks" scope="SOLUTION"/>
          <view v-for="b in p.response.blanks" :key="b.blank_id"><ExamBlocks :blocks="p.solution.answer?.values?.[b.blank_id]" scope="SOLUTION"/></view>
          <ExamBlocks :blocks="p.solution.analysis" scope="SOLUTION"/>
        </view>
        <view v-if="model.photo && reason && model.visible" class="caption">{{gradeFor(p)?'得分 '+gradeFor(p).score+' / '+maxFor(p):'待批改'}}　{{p.feedback}}</view>
        <view v-if="!reason" class="editor">
          <view v-if="p.zero" class="warning">无效填涂按零分计，需更正请先处理扫描结果。</view>
          <view v-for="f in p.fields" :key="f.label">
            <view class="row score">
              <text>{{f.label}}</text>
              <input type="digit" placeholder="待评" :value="f.value" :disabled="busy || p.zero" @input="change(f,$event.detail.value)"/>
              <text>/ {{f.max}}</text>
              <button v-if="!p.zero" class="link" :disabled="busy" @click="change(f,f.max)">满分</button>
              <button v-if="!p.zero" class="link" :disabled="busy" @click="change(f,0)">零分</button>
            </view>
            <view v-if="f.value!=='' && !validField(f)" class="warning">请输入 0 至 {{f.max}} 分，按 0.5 分递增</view>
          </view>
          <textarea auto-height class="feedback" maxlength="10000" placeholder="填写本小问评语（选填）" :disabled="busy"
            :value="p.feedback" @input="feedback(p,$event.detail.value)"/>
        </view>
      </template>
    </view>
    <view v-if="model.items.length>1" class="row">
      <button class="link" :disabled="!index || busy" @click="jump(index-1)">上一题</button>
      <button v-if="!reason && done<fields.length" class="link" :disabled="busy" @click="jump(firstPending)">定位待评</button>
      <button class="link" :disabled="index===model.items.length-1 || busy" @click="jump(index+1)">下一题</button>
    </view>
    <view v-if="!reason">
      <view class="caption">{{model.photo?'暂存可保留整卷分数和已有批注。':'未提交的评分只保留在本次登录中。'}}空白分数不会按零分提交。</view>
      <button v-if="model.photo" class="link use" :disabled="busy || done===0 || invalid" @click="emit('save',false)">暂存整卷评分</button>
      <button class="primary" :disabled="busy || done!==fields.length" @click="emit('save',true)">{{busy?'正在核对…':regrading?'提交重新批改':'完成批改'}}</button>
    </view>
  </view>
</template>
<script setup>
import {ref,computed} from 'vue'
import {marked,modeNames,validField,canSelect,cardPages} from '../api/grading.js'
import AnswerField from './AnswerField.vue'
import ExamBlocks from './ExamBlocks.vue'
import AnswerImage from './AnswerImage.vue'
const props=defineProps({ctx:Object,exam:Object,group:Object,copy:Object,model:Object,reason:String,canRegrade:Boolean,regrading:Boolean,busy:Boolean,notice:String})
const emit=defineEmits(['save','back','select','regrade'])
const edited=ref(false)
const index=ref(0),page=ref(0),showPages=ref(false),cards=ref([]),imageError=ref('')
const showCard=computed(()=>props.copy.answer_mode==='CARD' && props.ctx.can('sheet:detail') && props.ctx.can('sheet:read'))
const pages=computed(()=>props.model.photo?props.model.images:cards.value)
const current=computed(()=>props.model.items[index.value])
const fields=computed(()=>props.model.items.flatMap(q=>q.parts.flatMap(p=>p.fields || [])))
const numbers=computed(()=>props.model.items.map(q=>'第 '+q.no+' 题'+(props.reason?'':q.parts.some(p=>p.fields?.some(f=>!validField(f)))?' · 待评':' · 已评')))
const firstPending=computed(()=>props.model.items.findIndex(q=>q.parts.some(p=>p.fields?.some(f=>!validField(f)))))
const done=computed(()=>fields.value.filter(validField).length)
const invalid=computed(()=>fields.value.some(f=>f.value!=='' && !validField(f)))
const maximum=computed(()=>fields.value.reduce((s,f)=>s+f.max,0))
const total=computed(()=>fields.value.reduce((s,f)=>s+(validField(f)?Number(f.value):0),0))
const maxFor=p=>p.fields.reduce((s,f)=>s+f.max,0)
const gradeFor=p=>p.fields.every(validField)?{status:'MARKED',score:p.fields.reduce((s,f)=>s+Number(f.value),0),feedback:p.feedback}:null
function reference(p){
  const a=p.solution.answer
  if(a?.kind==='boolean')return a.value?'正确':'错误'
  return (a?.option_ids || []).map(id=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[p.response.options?.findIndex(o=>o.option_id===id)]).join('、')
}
function change(f,value){
  if(props.busy || props.reason)return
  edited.value=true
  f.value=String(value)
}
function feedback(p,value){
  if(props.busy || props.reason)return
  edited.value=true
  p.feedback=value
}
function jump(i){
  if(i<0 || i>=props.model.items.length)return
  index.value=i
  uni.pageScrollTo({scrollTop:0,duration:0})
}
async function toggleCard(){
  if(showPages.value){showPages.value=false;return}
  imageError.value='正在读取…'
  try{
    if(!cards.value.length)cards.value=(await cardPages(props.ctx,props.copy.history_id)).map(p=>p.page_id)
    if(!cards.value.length)throw new Error('暂无可查看卡页')
    imageError.value=''
    showPages.value=true
  }catch(e){imageError.value=e.message}
}
</script>
<style scoped>
.name{font-weight:650;font-size:34rpx}
.sheet .tag{margin-left:16rpx}
.sheet .back,.sheet .pick{flex:none;white-space:nowrap}
.sheet .pick{padding:0 16rpx;background:#f0f5fd;border-radius:16rpx}
.sheet .detail{font-size:28rpx;line-height:1.55}
.sheet .caption{font-size:26rpx}
.sheet .use{margin:18rpx 0;background:#e5efff;border-radius:18rpx}
.result{color:#096352;font-size:36rpx;font-weight:650;margin-top:16rpx}
.notice{color:#185698;background:#edf4ff;border-radius:16rpx;padding:18rpx;margin-top:12rpx}
.bar{background:#143e75;color:white;position:sticky;top:var(--window-top,0);z-index:3;padding:20rpx 26rpx;margin-bottom:20rpx;border-radius:20rpx;font-size:28rpx}
.part{margin-top:20rpx}
.label{font-weight:600;margin:12rpx 0}
.editor{padding:18rpx;background:#eef5ff;border-radius:20rpx;margin:20rpx 0}
.score{font-size:28rpx;padding:6rpx 0}
.score input{background:white;text-align:center;font-size:32rpx;font-weight:650;width:116rpx;color:#1554b6;height:44px;border-radius:14rpx}
.score .link{padding:0 12rpx;min-width:44px;background:#dceaff;border-radius:14rpx;font-weight:600}
.feedback{box-sizing:border-box;background:white;width:100%;padding:18rpx;margin-top:15rpx;border-radius:16rpx;min-height:92rpx;font-size:28rpx}
.primary{font-size:31rpx;margin-top:18rpx;background:#175ac5;color:white;border-radius:18rpx}
.primary[disabled]{background:#e8eef6;color:#566982}
.warning{color:#9e431e;font-size:26rpx}
</style>
