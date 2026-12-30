<template>
  <view class="sheet">
    <view class="row"><text class="section">个人学情 · 近 30 天</text><button class="link" @click="load(limit)">刷新</button></view>
    <view class="tabs">
      <button v-for="item in ranges" :key="item.value" :class="{active:limit===item.value}" @click="load(item.value)">{{item.label}}</button>
    </view>
    <PageState v-if="state" :state="state" :message="message" @retry="load(limit)"/>
    <view v-else-if="!summary.exam_count" class="caption">暂无可统计考试</view>
    <template v-else>
      <view class="hero">
        <view class="score"><text>综合得分率</text>　{{rate(summary.score_rate)}}</view>
        <view>考试 {{summary.exam_count}} 场　缺考 {{summary.absent_count ?? '—'}} 次</view>
        <view class="metrics">
          <view>最近一场<text>{{data.latest_exam?.absent?'缺考':rate(data.latest_exam?.score_rate)}}</text></view>
          <view>最高得分率<text>{{rate(summary.highest_score_rate)}}</text></view>
          <view>薄弱知识点<text>{{points.length?weak.length+' 项':'—'}}</text></view>
        </view>
      </view>
      <view class="caption">按有效成绩的累计得分和满分计算，缺考不计零分。</view>
    </template>
  </view>
  <template v-if="!state">
    <view v-if="exams.length" class="sheet">
      <view class="section">成绩趋势</view>
      <view v-for="exam in exams" :key="exam.exam_id" class="line">
        <view class="row"><text class="name">{{exam.name}}</text><text class="pct">{{exam.absent?'缺考':rate(exam.score_rate)}}</text></view>
        <view v-if="!exam.absent && exam.score_rate!=null" class="track"><view :style="{width:rate(exam.score_rate)}"/></view>
        <view class="row">
          <text class="caption">{{exam.date}}{{exam.mark}}</text>
          <button v-if="exam.exam_history_id && maySee && !exam.absent" class="link" @click="open(exam)">查看答卷</button>
        </view>
      </view>
    </view>
    <view v-if="summary.exam_count" class="sheet">
      <view class="row"><text class="section">知识点掌握</text><button v-if="mayReview" class="link" @click="book">我的错题本</button></view>
      <view v-if="!points.length" class="caption">暂无可统计的知识点</view>
      <view v-else class="caption">优先展示薄弱项，少于 5 次作答仅供参考。</view>
      <view v-for="point in points.slice(0,count)" :key="point.knowledge_point_id" class="line">
        <view class="row"><text class="name">{{point.name}}</text><text class="tag" :class="{weak:point.priority}">{{point.status}}</text></view>
        <view class="row"><text class="caption">{{point.exam_count}} 场 · {{point.answer_count}} 次作答 · {{point.error_count}} 次失分</text><text class="pct">{{rate(point.score_rate)}}</text></view>
        <button v-if="mayReview && point.ids.length" class="link" @click="show(point)">{{selected===point.knowledge_point_id?'收起错题':'复习错题（'+point.ids.length+'）'}}</button>
        <view v-if="selected===point.knowledge_point_id && mayReview">
          <StudyList v-if="scope?.accessible" :ctx="scope" :question-ids="point.ids"/>
          <view v-else class="caption">{{hint}}</view>
        </view>
      </view>
      <button v-if="points.length>count" class="link" @click="count+=6">查看更多知识点</button>
    </view>
    <view v-if="data.attendance_counts && ctx.can('attendance:read')" class="sheet">
      <view class="row"><text class="section">本学年考勤</text><button class="link" @click="attendance">考勤明细</button></view>
      <template v-if="total">
        <view class="row"><text>到课率 {{rate(attended/total)}}</text><text class="caption">共 {{total}} 课次</text></view>
        <view class="track"><view :style="{width:rate(attended/total)}"/></view>
        <view class="caption">到课包含迟到和补课，休学课次不参与统计。</view>
        <view class="counts"><view v-for="item in counts" :key="item.name">{{item.name}} {{item.value}}</view></view>
      </template>
      <view v-else class="caption">暂无签到记录</view>
    </view>
  </template>
</template>
<script setup>
import {computed,ref,shallowRef} from 'vue'
import {personalAnalysis} from '../api/teaching.js'
import {openFeature,useTask,workspace} from '../utils/work.js'
import {session} from '../utils/session.js'
import PageState from './PageState.vue'
import StudyList from './StudyList.vue'
const props=defineProps({ctx:Object})
const owner=session(),{state,message,run}=useTask()
const ranges=[{label:'最近一场',value:1},{label:'最近三场',value:3},{label:'全部考试',value:0}]
const data=ref({}),limit=ref(3),count=ref(6),selected=ref(''),scope=shallowRef(),hint=ref('')
const summary=computed(()=>data.value.summary || {})
const rate=value=>value==null || !Number.isFinite(Number(value))?'—':(Number(value)*100).toFixed(1)+'%'
const exams=computed(()=>(data.value.exams || []).map(e=>({...e,date:String(e.time || '').slice(0,10),
  mark:e.absent || e.score==null || e.max_score==null?'':'　'+e.score+' / '+e.max_score+' 分'})))
const points=computed(()=>(data.value.knowledge_points || []).filter(p=>p.direct!==false).map(p=>{
  const priority=!!p.weak && !p.insufficient_sample && p.score_rate!=null
  const status=p.score_rate==null?'未考查':p.insufficient_sample?'样本不足':priority?'需补漏':p.score_rate>=.8?'掌握良好':'待巩固'
  return {...p,priority,status,ids:(data.value.mistake_ids?.[p.knowledge_point_id] || []).map(String)}
}).sort((a,b)=>Number(b.priority)-Number(a.priority)))
const weak=computed(()=>points.value.filter(p=>p.priority))
const maySee=computed(()=>['student:exam','exam:read','exam:answers','exam:history','student:results'].every(props.ctx.can))
const mayReview=computed(()=>['question:read','mistakes:read'].every(props.ctx.can))
const counts=computed(()=>Object.entries({PRESENT:'正常',LATE:'迟到',MAKEUP:'补课',LEAVE:'请假',ABSENT:'缺勤'})
  .map(([key,name])=>({name,value:Number(data.value.attendance_counts?.[key] || 0)})))
const total=computed(()=>counts.value.reduce((sum,item)=>sum+item.value,0))
const attended=computed(()=>counts.value.slice(0,3).reduce((sum,item)=>sum+item.value,0))
function load(n){
  limit.value=n
  selected.value=''
  count.value=6
  return run(()=>personalAnalysis(props.ctx,n),v=>{data.value=v})
}
async function show(point){
  if(selected.value===point.knowledge_point_id){selected.value='';return}
  selected.value=point.knowledge_point_id
  scope.value=null
  hint.value='正在读取错题…'
  try{scope.value=await workspace(owner,'ROLE_STUDENT','mistakes')}
  catch(e){hint.value=e.message}
}
function open(exam){
  uni.navigateTo({url:'/pages/attempt/attempt?feature=exams&results=1&exam='+encodeURIComponent(exam.exam_id)+'&history='+encodeURIComponent(exam.exam_history_id)})
}
function book(){openFeature('ROLE_STUDENT','mistakes')}
function attendance(){openFeature('ROLE_STUDENT','absences')}
load(3)
</script>
<style scoped>
.sheet .section{margin:8rpx 0 16rpx}
.tabs,.metrics,.counts{display:flex;justify-content:space-between;gap:8rpx}
.tabs{margin:10rpx 0 22rpx;background:#f0f4fa;border-radius:20rpx;padding:6rpx}
.tabs button{flex:1;margin:0;font-size:27rpx;line-height:44px;padding:0;background:transparent;color:#425a79;border-radius:16rpx}
.tabs .active{background:#175ac5;color:white;font-weight:600}
.hero{background:linear-gradient(120deg,#143f82,#1765ba);color:white;padding:26rpx;border-radius:22rpx;margin-bottom:18rpx;font-size:26rpx}
.score{font-size:55rpx;font-weight:700;line-height:1.4}
.score text{font-size:29rpx;vertical-align:middle}
.metrics{margin-top:26rpx;padding-top:18rpx;border-top:1px solid #ffffff40;color:#e2efff}
.metrics text{display:block;color:white;font-size:32rpx;font-weight:650}
.sheet .caption{font-size:26rpx}
.line{padding:20rpx 0;border-bottom:1px solid #e6edf7}
.line:last-child{border:0;padding-bottom:0}
.name{font-weight:600}
.track{height:14rpx;border-radius:10rpx;background:#edf2f8;overflow:hidden;margin:16rpx 0}
.track view{background:#2672ce;height:100%;border-radius:10rpx}
.pct,.tag,.line .link{flex-shrink:0}
.pct{color:#1554ac;font-weight:650}
.tag.weak{background:#fff1dd;color:#944907}
.counts{margin-top:20rpx;flex-wrap:wrap;font-size:26rpx}
</style>
