<template>
  <view class="work">
    <PageState v-if="state" :state="state" :message="message" @retry="load" />
    <PageState v-else-if="ctx && !ctx.accessible" state="forbidden" />
    <template v-else-if="ctx">
      <WorkHome v-if="feature === 'home'" :ctx="ctx" />
      <WeekSchedule v-else-if="feature === 'schedule' || feature === 'timetable'" :ctx="ctx" />
      <ClassList v-else-if="feature === 'classes' || feature === 'profile'" :ctx="ctx" />
      <Attendance v-else-if="feature === 'attendance'" :ctx="ctx" />
      <StudyList v-else :ctx="ctx" />
    </template>
    <button v-if="standalone || state === 'forbidden' || (ctx && !ctx.accessible)" class="link" @click="account">返回我的账号</button>
  </view>
</template>
<script setup>
import { provide, ref, shallowRef } from 'vue'
import { onLoad, onShow, onHide } from '@dcloudio/uni-app'
import { logout, session, sessionRevision } from '../../utils/session.js'
import { workspace, useTask } from '../../utils/work.js'
import PageState from '../../components/PageState.vue'
import WorkHome from '../../components/WorkHome.vue'
import WeekSchedule from '../../components/WeekSchedule.vue'
import StudyList from '../../components/StudyList.vue'
import ClassList from '../../components/ClassList.vue'
import Attendance from '../../components/Attendance.vue'

let role
// 限于当前页面生命周期，切换会话后即丢弃，不写入设备存储。
const attendanceDraft = shallowRef(null)
provide('attendanceDraft', attendanceDraft)
let revision
const feature = ref(''), ctx = shallowRef(null), standalone = ref(false)
const { state, message, run } = useTask()
onLoad(query => { role = query.role; feature.value = query.feature })
onShow(load)
onHide(() => { ctx.value = null })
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
