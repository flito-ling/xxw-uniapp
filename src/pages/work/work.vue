<template>
  <view class="work">
    <PageState v-if="resuming" state="loading" message="正在恢复工作台…" />
    <PageState v-if="pageState" :state="pageState" :message="message" @retry="load" />
    <view v-if="!pageState && !!ctx" v-show="!resuming">
      <WorkHome v-if="feature === 'home'" :ctx="ctx" />
      <WeekSchedule v-else-if="feature === 'schedule' || feature === 'timetable'" :ctx="ctx" />
      <ClassList v-else-if="feature === 'classes' || feature === 'profile'" :ctx="ctx" />
      <Attendance v-else-if="feature === 'attendance'" :ctx="ctx" />
      <Absences v-else-if="feature === 'absences'" :ctx="ctx" />
      <PersonalAnalysis v-else-if="feature === 'analysis'" :ctx="ctx"/>
      <Teaching v-else-if="feature === 'teaching'" :ctx="ctx"/>
      <SchoolOverview v-else-if="feature === 'overview' || feature === 'staff'" :ctx="ctx"/>
      <StudyList v-else-if="['exams','homework','practice','favorites','mistakes'].includes(feature)" :ctx="ctx" />
    </view>
    <button v-if="standalone || pageState === 'forbidden'" class="link" @click="account">返回我的账号</button>
  </view>
</template>
<script setup>
import { computed, provide, ref, shallowRef } from 'vue'
import { onLoad, onShow, onHide } from '@dcloudio/uni-app'
import { logout, session, sessionRevision } from '../../utils/session.js'
import { workspace, useTask } from '../../utils/work.js'
import PageState from '../../components/PageState.vue'
import WorkHome from '../../components/WorkHome.vue'
import WeekSchedule from '../../components/WeekSchedule.vue'
import StudyList from '../../components/StudyList.vue'
import ClassList from '../../components/ClassList.vue'
import Attendance from '../../components/Attendance.vue'
import Absences from '../../components/Absences.vue'
import PersonalAnalysis from '../../components/PersonalAnalysis.vue'
import Teaching from '../../components/Teaching.vue'
import SchoolOverview from '../../components/SchoolOverview.vue'

let role
// 限于当前页面生命周期，切换会话后即丢弃，不写入设备存储。
const attendanceDraft = shallowRef(null)
provide('attendanceDraft', attendanceDraft)
let revision
const feature = ref(''), ctx = shallowRef(null), standalone = ref(false)
const { state, message, run, cancel } = useTask()
// 小程序会单独计算各个 wx:elif 条件。未取得上下文时只渲染状态，避免传递整个对象给视图层。
const pageState = computed(() => {
  if (state.value) return state.value
  if (!ctx.value) return 'loading'
  return ctx.value.accessible ? '' : 'forbidden'
})
onLoad(query => { role = query.role; feature.value = query.feature })
// 相机或微信文件选择器可能触发 onHide。仅在这种情况下保留组件，重新鉴权后再显示。
const resuming = ref(false)
let picking=false,sequence=0
provide('openPicker',invoke=>{
  picking=true
  const finish=()=>{picking=false}
  try{invoke(finish)}catch(e){finish();throw e}
})
onHide(()=>{
  sequence++
  resuming.value=!!ctx.value && picking
  if (!resuming.value) {
    // 进入后台或下一级页面时，旧鉴权响应不能把已隐藏的页面恢复为就绪。
    cancel()
    ctx.value = null
  }
})
onShow(async()=>{
  const seq=++sequence
  if(resuming.value && ctx.value){
    try{
      if(await ctx.value.revalidate()){
        if(seq===sequence)resuming.value=false
        return
      }
    }catch{ /* 改由正常入口重新加载权限 */ }
  }
  if(seq!==sequence)return
  resuming.value=false
  load()
})
function account() { uni.reLaunch({ url: '/pages/index/index' }) }
function load() {
  const owner = session()
  if (!owner) return logout()
  if (revision !== sessionRevision()) attendanceDraft.value = null
  revision = sessionRevision()
  standalone.value = getCurrentPages().length === 1
  run(() => workspace(owner,role,feature.value), result => {
    if (!result.can('attendance:start')) attendanceDraft.value = null
    ctx.value = result
    uni.setNavigationBarTitle({ title: result.title })
  })
}
</script>
