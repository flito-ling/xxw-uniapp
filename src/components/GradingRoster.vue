<template>
  <view class="sheet cover">
    <view class="caption">收卷进度 · 按学生统计</view>
    <view class="section">{{exam.name}}</view>
    <view class="counts">
      <view><text>{{submitted}} / {{groups.length}}</text>已交人数</view>
      <view><text>{{complete}}</text>已批改</view>
      <view><text>{{groups.length-submitted}}</text>未交</view>
    </view>
    <view class="track"><view :style="{width:groups.length?submitted/groups.length*100+'%':'0%'}"/></view>
  </view>
  <view v-if="ctx.can('exam:grade') && exam.grading_mode!=='ASSIGNED'" class="sheet">
    <button class="link" :disabled="reading" @click="toggleChanges">{{showChanges?'收起记录':'阅卷修改记录'}}</button>
    <template v-if="showChanges">
      <view v-for="r in logs" :key="r.id" class="copy">
        <view>{{r.student}} · {{modeNames[r.answer_mode]}} · 第 {{r.question_no}} 题第 {{r.part_no}} 问</view>
        <view class="points">{{r.old_score}} → {{r.new_score}} 分</view>
        <view v-for="key in blankChanges(r)" :key="key">{{key}} · {{r.old_blanks?.[key] ?? '—'}} → {{r.new_blanks?.[key] ?? '—'}}</view>
        <view class="caption">{{r.actor}} · {{r.changed_at}} {{r.change_kind==='REVIEW_DRAFT'?'复核草稿':r.change_kind==='REVIEW_PUBLISH'?'复核返卷':''}}</view>
        <view v-if="r.reason">{{r.reason}}</view>
      </view>
      <view v-if="logError" class="warning">{{logError}}</view>
      <view v-else-if="!logs.length && !reading" class="caption">暂无可查看的改分记录</view>
      <button v-if="more || logError" class="link" :disabled="reading" @click="loadChanges">{{logError?'重新加载':'加载更早记录'}}</button>
    </template>
  </view>
  <view class="row filter-bar">
    <input class="search" v-model="query" placeholder="姓名、账号或班级"/>
    <picker :range="modes" range-key="name" :value="mode" @change="mode=Number($event.detail.value)">
      <view class="pick">{{modes[mode].name}} ▾</view>
    </picker>
    <button class="link" @click="emit('refresh')">刷新</button>
  </view>
  <view class="tabs">
    <button v-for="tab in tabs" :key="tab.id" :class="{active:filter===tab.id}" @click="filter=tab.id">{{tab.name}}</button>
  </view>
  <view v-if="exam.grading_mode==='ASSIGNED'" class="detail">本场按题分配，请从电脑端的批改任务进入。</view>
  <PageState v-if="!filtered.length" state="empty" :message="groups.length?'没有符合条件的学生':'暂无可见学生'"/>
  <view v-for="g in visible" :key="g.student" class="sheet">
    <view class="row">
      <text class="name">{{g.name}}</text>
      <text v-if="!g.copies.length" class="tag absent">未交卷</text>
      <text v-else-if="marked(g.current)" class="tag">已批改</text>
      <text v-else class="tag wait">{{g.current?'待批改':'请核对计分答卷'}}</text>
    </view>
    <view class="caption">{{g.student}}{{g.classes?' · '+g.classes:''}}</view>
    <view v-for="copy in g.copies" :key="copy.history_id" class="row copy">
      <view>
        <view>{{modeNames[copy.answer_mode]}}<text v-if="g.copies.length>1" class="use">{{chosen(copy)?'计分':'备选'}}</text></view>
        <view class="caption">{{formatTime(copy.submit_time)}}</view>
      </view>
      <view v-if="marked(copy) && copy.total_score!=null" class="points">{{copy.total_score}} 分</view>
      <button v-if="ctx.can('exam:answers') && exam.grading_mode!=='ASSIGNED' && copy.grading_mode!=='ASSIGNED'"
        class="link" :class="{primary:!lockReason(ctx,exam,copy)}" @click="open(copy)">{{lockReason(ctx,exam,copy)?'查看':'去批改'}}</button>
    </view>
  </view>
  <Pager :page="page" :size="size" :total="filtered.length" @change="page=$event"/>
</template>
<script setup>
import {computed,ref,watch} from 'vue'
import {marked,chosen,modeNames,lockReason,gradingChanges} from '../api/grading.js'
import PageState from './PageState.vue'
import Pager from './Pager.vue'
const props=defineProps({ctx:Object,exam:Object,groups:Array})
const emit=defineEmits(['refresh'])
const showChanges=ref(false),logs=ref([]),reading=ref(false),logError=ref(''),more=ref(false)
const blankChanges=r=>[...new Set([...Object.keys(r.old_blanks||{}),...Object.keys(r.new_blanks||{})])]
  .filter(key=>r.old_blanks?.[key]!==r.new_blanks?.[key])
function toggleChanges(){
  showChanges.value=!showChanges.value
  logs.value=[]
  more.value=false
  if(showChanges.value)loadChanges()
}
async function loadChanges(){
  if(reading.value)return
  reading.value=true
  logError.value=''
  try{
    const data=await gradingChanges(props.ctx,props.exam.id,logs.value[logs.value.length-1]?.id)
    logs.value.push(...data)
    more.value=data.length===50
  }catch(e){logError.value=e.message || '无法读取改分记录'}
  finally{reading.value=false}
}
const modes=[{id:'',name:'全部方式'},...Object.entries(modeNames).map(([id,name])=>({id,name}))]
const mode=ref(0)
const query=ref(''),filter=ref(''),page=ref(1),size=12
const tabs=[{id:'',name:'全部'},{id:'todo',name:'待批改'},{id:'done',name:'已批改'},{id:'missing',name:'未交'}]
const submitted=computed(()=>props.groups.filter(g=>g.copies.length).length)
const complete=computed(()=>props.groups.filter(g=>marked(g.current)).length)
const filtered=computed(()=>props.groups.filter(g=>{
  if(mode.value && !g.copies.some(c=>c.answer_mode===modes[mode.value].id))return false
  const status=!g.copies.length?'missing':marked(g.current)?'done':'todo'
  return (!filter.value || filter.value===status) && [g.name,g.student,g.classes].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())
}))
const visible=computed(()=>filtered.value.slice((page.value-1)*size,page.value*size))
watch(mode,()=>{if(mode.value && filter.value==='missing')filter.value=''})
watch(filter,v=>{if(v==='missing')mode.value=0})
watch([query,filter,mode],()=>{page.value=1})
function formatTime(value){return String(value).replace('T',' ').slice(0,16)}
function open(copy){
  uni.navigateTo({url:'/pages/mark/mark?exam='+encodeURIComponent(props.exam.id)+'&history='+encodeURIComponent(copy.history_id)})
}
</script>
<style scoped>
.filter-bar .pick{padding:0;white-space:nowrap;font-size:26rpx}
.filter-bar .search{font-size:26rpx;padding:0 18rpx}
.sheet.cover{background:linear-gradient(120deg,#153c74,#175eb7);color:white}
.cover .caption{color:#cee3ff}
.cover .section{margin:6rpx 0 24rpx;font-size:37rpx}
.counts,.tabs{display:flex;align-items:center;justify-content:space-between}
.counts{color:#e4f1ff;font-size:26rpx}
.counts text{display:block;font-size:40rpx;font-weight:650;color:white}
.track{height:10rpx;margin-top:22rpx;border-radius:10rpx;background:#ffffff38;overflow:hidden}
.track view{height:100%;background:#78ebd1}
.tabs{background:#e3ebf8;padding:6rpx;border-radius:20rpx;margin-bottom:20rpx}
.tabs button{flex:1;font-size:28rpx;background:transparent;color:#476184;padding:0;line-height:44px}
.tabs .active{background:white;color:#1650b0;font-weight:650;border-radius:16rpx}
.name{font-size:34rpx;font-weight:650}
.sheet .caption{font-size:26rpx}
.copy{border-top:1px solid #e4ebf6;margin-top:18rpx;padding-top:16rpx}
.copy .link{flex:none;padding:0 26rpx;background:#e9f2ff;border-radius:16rpx}
.copy .primary{background:#175ac5;color:#fff}
.use{font-size:24rpx;color:#275bac;margin-left:16rpx}
.points{color:#0a675c;font-weight:650}
.wait{color:#935206;background:#fff1da}
.absent{color:#526783;background:#eff3f8}
</style>
