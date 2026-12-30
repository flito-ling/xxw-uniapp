<template>
  <view class="row filter-bar">
    <input v-model="query" class="search" placeholder="搜索考试或作业"/>
    <button class="link" :disabled="busy" @click="load">刷新</button>
  </view>
  <view v-if="showNotice" class="detail">{{notice}}</view>
  <PageState v-if="state" :state="state" :message="message" @retry="load"/>
  <PageState v-else-if="!filtered.length" state="empty" :message="query.trim() ? '没有匹配的作业或考试' : '暂无作业或考试'"/>
  <view v-else v-for="e in filtered" :key="e.id" class="sheet">
    <view class="row"><text class="tag">{{typeText[e.exam_type]}}</text>{{statusText[e.status]}}</view>
    <view class="section">{{e.name}}</view>
    <view class="caption">{{e.start_time}}　{{e.duration}} 分钟</view>
    <button v-if="canCollect(ctx,e)" class="mark" :disabled="busy" @click="collect(e)">收卷与批改</button>
    <button v-if="(e.status!=='DRAFT' && e.can_collect!==false) || (publishable(ctx,e) && ctx.can('exam:publish') && ctx.can('class:read'))" class="link expand"
      :disabled="busy" @click="open(e)">{{selected===e.id?'收起':e.status==='DRAFT'?'发布作业':'查看提交与成绩'}}</button>
    <template v-if="selected===e.id">
      <PageState v-if="task.state.value" :state="task.state.value" :message="task.message.value" @retry="detail(e)"/>
      <view v-else-if="e.status==='DRAFT' && !groups.length" class="detail">当前账号暂无任教班级，无法发布这份作业。</view>
      <template v-else-if="e.status==='DRAFT'">
        <picker :range="groups" range-key="class_name" :disabled="busy" @change="group=groups[$event.detail.value]">
          <view class="pick">{{group?.class_name || '选择班级'}} ▾</view>
        </picker>
        <picker :range="labels" :disabled="busy" @change="mode=Number($event.detail.value)">
          <view class="pick">作答方式　{{labels[mode]}} ▾</view>
        </picker>
        <button class="link" :disabled="!group || busy" @click="confirm(e)">确认发布</button>
      </template>
      <template v-else-if="report">
        <view class="section">未交 {{report.missing.length}} 人</view>
        <view v-for="r in report.missing" :key="r.account">{{r.real_name || r.account}}</view>
        <template v-if="report.submitted && ctx.can('exam:history')">
          <view class="section">可见已交答卷 {{report.submitted.length}} 份</view>
          <view v-for="r in report.submitted" :key="r.id">
            <view class="row">
              <text>{{r.real_name || r.student}}</text>
              <text>{{Number(r.is_marked)===1 && r.total_score!=null ? r.total_score+' 分':'待批改或未公布'}}</text>
            </view>
            <TeacherFeedback v-if="portalEnabled && ctx.role==='ROLE_TEACHER' && ctx.can('user:follow') && e.created_by===ctx.account && e.exam_type==='FORMAL_EXAM' && e.purpose==='TEACHING' && Number(r.is_marked)===1 && r.total_score!=null" :ctx="ctx" :row="r"/>
          </view>
        </template>
      </template>
    </template>
  </view>
</template>
<script setup>
import {ref,computed} from 'vue'
import {staffExams,participation,publishable,publish} from '../api/teaching.js'
import {canCollect} from '../api/grading.js'
import {myClasses} from '../api/school.js'
import {statusText,typeText} from '../api/study.js'
import {useTask,writeError} from '../utils/work.js'
import PageState from './PageState.vue'
import TeacherFeedback from './TeacherFeedback.vue'
import {portalEnabled} from '../api/parentPortal.js'
const {ctx}=defineProps({ctx:Object})
const {state,message,run}=useTask(),task=useTask()
const rows=ref([]),groups=ref([]),report=ref(),group=ref(),mode=ref(0),selected=ref(),busy=ref(false),notice=ref(''),query=ref('')
const publishedId=ref(null)
const labels=['线上','答题卡','拍照'],modes=['ONLINE','CARD','PHOTO']
const filtered=computed(()=>rows.value.filter(e=>e.name?.includes(query.value.trim())))
const showNotice=computed(()=>!!notice.value && (publishedId.value==null || filtered.value.some(row=>row.id===publishedId.value)))
function load(){
  selected.value=null
  return run(()=>staffExams(ctx),v=>{rows.value=v})
}
function collect(e){
  uni.navigateTo({url:'/pages/mark/mark?exam='+encodeURIComponent(e.id)})
}
function open(e){
  if(selected.value===e.id){selected.value=null;return}
  selected.value=e.id
  detail(e)
}
function detail(e){
  group.value=null;mode.value=0;report.value=null
  if(e.status==='DRAFT')task.run(()=>myClasses(ctx),v=>{groups.value=v})
  else task.run(()=>participation(ctx,e),v=>{report.value=v})
}
function confirm(e){
  if(!group.value || busy.value)return
  const target=group.value,choice=mode.value
  busy.value=true
  uni.showModal({title:'发布作业',content:[e.name,target.class_name,e.start_time,e.duration+' 分钟',labels[choice]].join(' · '),
    success:async res=>{
      if(!res.confirm){busy.value=false;return}
      publishedId.value=null
      notice.value='正在核对发布状态'
      try{await publish(ctx,e,target,modes[choice])}catch(err){notice.value=writeError(err)}
      await load()
      const latest=rows.value.find(row=>row.id===e.id)
      if(!state.value && latest && ['PUBLISHED','ONGOING','FINISHED'].includes(latest.status)){
        publishedId.value=e.id
        notice.value=e.name+' 已发布'
      }else notice.value='发布未确认，请先刷新核对状态'
      busy.value=false
    },fail:()=>{busy.value=false}})
}
load()
</script>
<style scoped>
.sheet .mark{background:#175ac5;color:#fff;font-size:30rpx;border-radius:18rpx;margin-top:20rpx}
.sheet .expand { margin-top: 20rpx; background: #edf4ff; border-radius: 18rpx; font-weight: 600; }
</style>
