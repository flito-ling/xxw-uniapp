<template>
  <ExerciseSetup v-if="ctx.key==='practice' && ctx.can('learning:exercise') && ctx.can('question:read') && ready" :ctx="ctx"/>
  <view v-if="questions && pointOptions.length>1" class="row">
    <picker :range="pointOptions" range-key="label" @change="point=pointOptions[$event.detail.value].id">
      <view class="pick">{{ pointNames[point] || '全部知识点' }} ▾</view>
    </picker>
  </view>
  <button v-if="choices.length" class="link" :disabled="busy" @click="review">重做选中题目（{{choices.length}}）</button>
  <view class="row filter-bar">
    <input v-model="keyword" class="search" :placeholder="questions ? '搜索题目编号或摘要' : '搜索名称'" />
    <button class="link" @click="load">刷新</button>
  </view>
  <view v-if="!questions" class="row filters">
    <picker :range="options" range-key="label" @change="filter = options[$event.detail.value].value">
      <view class="pick">{{ statusText[filter] || '全部状态' }} ▾</view>
    </picker>
    <picker v-if="ctx.key === 'practice'" :range="types" range-key="label" @change="kind = types[$event.detail.value].value">
      <view class="pick">{{ typeText[kind] || '全部类型' }} ▾</view>
    </picker>
  </view>
  <PageState v-if="state" :state="state" :message="message" @retry="load" />
  <template v-else>
    <PageState v-if="!filtered.length" state="empty" :message="rows.length ? '没有匹配的记录' : '暂无记录'" />
    <view v-for="r in visible" :key="r.key" class="sheet">
      <template v-if="questions">
        <view class="row">
          <text class="tag">题号 {{ r.question_id }}</text>
          <text v-if="r.wrong_count != null" class="caption">答错 {{ r.wrong_count }} 次</text>
        </view>
        <view class="section">{{ r.title || '暂无摘要' }}</view>
        <view v-if="r.last_wrong_time" class="caption">最近答错　{{ r.last_wrong_time }}</view>
        <view class="row controls">
          <button v-if="ctx.can('exam:answers') && (r.exam_history_id || ctx.can('exam:history'))" class="link" @click="open(r)">
            {{ selected === r.key ? '收起题目' : '查看题目' }}
          </button>
          <button v-if="ctx.key==='mistakes' && ctx.can('mistakes:note')" class="link"
            @click="noted=noted===r.key?'':r.key">{{ noted===r.key?'收起笔记':r.has_note?'查看笔记':'写笔记' }}</button>
          <button v-if="ctx.can('collection:read') && ctx.can(r.saved ? 'collection:delete' : 'collection:create')"
            :disabled="busy" class="link" @click="toggle(r)">{{ r.saved ? '取消收藏' : '收藏' }}</button>
        </view>
        <button v-if="ready && ctx.can('mistakes:review') && r.subject_id" class="link" @click="pick(r)">{{choices.includes(r)?'取消选题':'选入重做'}}</button>
        <MistakeNoteView v-if="noted===r.key && ctx.can('mistakes:note')" :ctx="ctx" :question="r.question_id" @saved="r.has_note=true"/>
        <view v-if="selected === r.key && ctx.can('exam:answers') && (r.exam_history_id || ctx.can('exam:history'))" class="detail">{{ detail }}</view>
      </template>
      <template v-else>
        <view class="row">
          <text class="tag">{{ r.exam_type==='REVIEW' ? (r.participated?'已提交':'不限时') : statusText[r.status] || r.status }}</text>
          <text class="caption">{{ r.participated ? '已参加' : '未参加' }}</text>
        </view>
        <view class="section">{{ r.name }}</view>
        <view class="caption">{{ typeText[r.exam_type] }}<text v-if="r.duration != null && r.exam_type!=='REVIEW'"> · {{ r.duration }} 分钟</text></view>
        <view v-if="r.start_time" class="caption">开始　{{ r.start_time }}</view>
        <view v-if="ctx.key !== 'practice'" class="caption">作答方式　{{ modeText(r) }}</view>
        <view v-if="r.submitted_modes" class="caption">已交　{{ modeText({answer_modes:r.submitted_modes}) }}</view>
        <view class="row controls">
        <template v-if="ctx.can('exam:history') && ctx.can('exam:answers')">
          <button v-if="canStart(r) && ctx.can('exam:take')" class="link start" @click="attempt(r,false)">进入线上作答</button>
          <button v-if="canPhoto(ctx,r)" class="link photo" @click="photo(r)">整卷拍照交卷</button>
          <button v-if="canResume(ctx,r)" class="link start" @click="attempt(r,false)">继续练习</button>
          <button v-if="r.participated && ctx.can('student:results')" class="link result" @click="attempt(r,true)">查看答卷与成绩</button>
        </template>
        <button v-if="canSheet(ctx,r) && !submittedSheet(r)" class="link photo" @click="sheet(r)">答题卡回收</button>
        <button class="link" @click="open(r)">{{ selected === r.key ? '收起详情' : '查看详情' }}</button>
        </view>
        <view v-if="selected === r.key" class="detail">{{ detail }}</view>
      </template>
    </view>
    <Pager :page="page" :size="size" :total="filtered.length" @change="page = $event" />
  </template>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import { exams, book, examTypes, statusText as examStatus, typeText, toggleCollection, questionText, examDetail } from '../api/study.js'
import { useTask, usePagedDetails, writeError } from '../utils/work.js'
import PageState from './PageState.vue'
import Pager from './Pager.vue'
import MistakeNoteView from './MistakeNoteView.vue'
import { canStart, canResume, modes } from '../api/attempt.js'
import { canSheet, submittedSheet } from '../api/sheet.js'
function sheet(row){
  uni.navigateTo({url:'/pages/sheet/sheet?feature='+ctx.key+'&exam='+encodeURIComponent(row.id)})
}
import { canPhoto } from '../api/photo.js'
function photo(row){
  uni.navigateTo({url:'/pages/photo/photo?feature='+ctx.key+'&exam='+encodeURIComponent(row.id)})
}
import { knowledgeNames, redo } from '../api/practice.js'
import ExerciseSetup from './ExerciseSetup.vue'
const labels = { ONLINE:'线上', CARD:'答题卡', PHOTO:'拍照' }
const modeText = row => modes(row).map(m => labels[m] || m).join('、')
function attempt(row,results) {
  uni.navigateTo({ url:'/pages/attempt/attempt?feature=' + ctx.key + '&exam=' + encodeURIComponent(row.id) + (results ? '&results=1' : '') })
}
const noted=ref('')
const { ctx, questionIds } = defineProps({ ctx: Object, questionIds:Array })
const questions = ['mistakes','favorites'].includes(ctx.key)
const keyword = ref(''), filter = ref(''), kind = ref(''), rows = ref([]), size = 10
const busy = ref(false)
const ready = computed(()=>['exam:take','exam:history','exam:answers','exam:read','student:practice'].every(ctx.can))
const choices=ref([]),point=ref(''),pointNames=ref({})
const pointOptions=computed(()=>[{id:'',label:'全部知识点'},...Array.from(new Set(rows.value.flatMap(r=>r.pointIds || [])))
  .map(id=>({id,label:pointNames.value[id] || '知识点 '+id}))])
function pick(r){
  const i=choices.value.indexOf(r)
  if(i>=0) choices.value.splice(i,1)
  else if(choices.value.length && choices.value[0].subject_id!==r.subject_id) uni.showToast({title:'请选同一学科',icon:'none'})
  else choices.value.push(r)
}
async function review(){
  if(busy.value)return
  busy.value=true
  try{const url=await redo(ctx,choices.value); choices.value=[];uni.navigateTo({url})}
  catch(e){uni.showModal({title:'请先核对练习记录',content:writeError(e),showCancel:false})}
  finally{busy.value=false}
}
const statusText = { ...examStatus, FINISHED:'已结束', ONGOING:ctx.key==='exams'?'考试中':'进行中' }
const options = [{ value: '', label: '全部状态' }, ...Object.keys(statusText).map(value => ({ value,label: statusText[value] }))]
const types = [{ value: '', label: '全部类型' }, ...examTypes.practice.map(value => ({ value,label: typeText[value] }))]
const { state, message, run } = useTask()
const filtered = computed(() => rows.value.filter(r => {
  const text = questions ? [r.question_id,r.title].join(' ') : r.name || ''
  return (!point.value || r.pointIds?.includes(point.value)) && text.toLowerCase().includes(keyword.value.trim().toLowerCase()) &&
    (!filter.value || filter.value === r.status) && (!kind.value || kind.value === r.exam_type)
}))
const { page, visible, selected, detail, close, expand } = usePagedDetails(filtered, [keyword,filter,kind,point], size)
watch([keyword,point,page],()=>{noted.value=''})
function load() {
  noted.value=''
  choices.value=[]
  close()
  return run(() => questions ? book(ctx) : exams(ctx), data => {
    const result = questions ? (questionIds ? data.filter(r=>questionIds.includes(String(r.question_id))) : data) : data.filter(r => examTypes[ctx.key].includes(r.exam_type))
    rows.value = result.map((r,i) => ({ ...r, key: String(r.id || r.question_id) + '-' + i }))
    if(questions && result.some(r=>r.pointIds.length)) knowledgeNames(ctx).then(names=>{pointNames.value=names}).catch(()=>{})
  })
}
function open(row) {
  return expand(row.key, () => questions ? questionText(ctx,row) : examDetail(ctx,row))
}
async function toggle(row) {
  if (busy.value) return
  busy.value = true
  try {
    await toggleCollection(ctx,row)
    await load()
  } catch (error) {
    message.value = writeError(error)
    state.value = 'error'
  } finally { busy.value = false }
}
load()
</script>
<style scoped>
.filters { margin: -14rpx 0 10rpx; }
.row.controls { flex-wrap: wrap; gap: 12rpx; margin-top: 24rpx; padding-top: 20rpx; border-top: 1px solid #ecf0f8; }
.controls .link { border-radius: 18rpx; padding: 0 16rpx; }
.controls .link.start { background: #2357be; color: #fff; padding: 0 26rpx; }
.controls .link.result, .controls .link.photo { background: #e9f2ff; }
.sheet .section { margin: 14rpx 0 8rpx; }
.sheet .caption { font-size: 27rpx; line-height: 1.7; }
</style>
