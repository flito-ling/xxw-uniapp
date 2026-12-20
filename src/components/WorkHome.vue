<template>
  <view class="hero">
    <view class="eyebrow">{{ ctx.profile.label }}工作台 · {{ day }}</view>
    <view class="heroTitle">{{ academic ? '教务服务' : '今日课程' }}</view>
    <view v-if="academic">工作台</view>
    <view v-else-if="!ctx.can('schedule:read') || !ctx.can('class:read')">暂无课表权限</view>
    <view v-else-if="loading">正在读取课表…</view>
    <view v-else-if="error">{{ error }}</view>
    <view v-else-if="!rows.length">今天没有排课</view>
    <view v-for="row in rows" :key="row.id" class="upcoming">
      <text>{{ row.start_time.slice(0,5) }}　{{ row.course_name }} · {{ row.class_name }}</text>
      <text v-if="row.attendance">{{ row.attendance }}</text>
    </view>
  </view>
  <view class="section">常用功能</view>
  <view class="tiles">
    <button v-for="entry in ctx.entries" :key="entry.id" class="tile" @click="openFeature(ctx.role,entry.id)">
      <view class="row"><text>{{ entry.name }}</text><text class="arrow">›</text></view>
      <view v-if="hints[entry.id]" class="caption">{{ hints[entry.id] }}</view>
    </button>
  </view>
</template>
<script setup>
import { ref, reactive } from 'vue'
import { openFeature } from '../utils/work.js'
import { today } from '../utils/calendar.js'
import { lessons } from '../api/school.js'
import { exams, mistakes, examTypes } from '../api/study.js'
import { history } from '../api/attendance.js'
import { countPendingExams, countPendingMistakes } from '../utils/homeStatus.js'

const { ctx } = defineProps({ ctx: Object })
const academic = ctx.role === 'ROLE_ADMINISTRATOR'
const day = today(), rows = ref([]), hints = reactive({}), loading = ref(true), error = ref('')
async function load() {
  try {
    if (!ctx.can('schedule:read') || !ctx.can('class:read')) return
    rows.value = await lessons(ctx,[day],!ctx.student)
    if (!ctx.student && ctx.can('attendance:read')) {
      const ids = [...new Set(rows.value.map(r => r.class_id))]
      const records = await Promise.all(ids.map(class_id => history(ctx,{ class_id, attendance_date: day })))
      const done = new Set(records.flat().map(r => r.class_course_id))
      rows.value.forEach(r => { r.attendance = done.has(r.id) ? '已考勤' : '待考勤' })
    }
  } catch (e) { error.value = e.message }
  finally { loading.value = false }
}
if (!academic) load()
if (ctx.student && ctx.can('exam:read')) {
  exams(ctx).then(data => {
    const ids = data.filter(e => e.participated).map(e => e.id)
    for (const key of ['exams','homework']) hints[key] = '待参加 ' + countPendingExams(data,ids,examTypes[key][0]) + ' 项'
  }).catch(() => { hints.exams = hints.homework = '状态读取失败' })
}
if (ctx.student && ctx.can('mistakes:read')) {
  mistakes(ctx).then(data => { hints.mistakes = '待复习 ' + countPendingMistakes(data) + ' 题' })
    .catch(() => { hints.mistakes = '状态读取失败' })
}
</script>
<style scoped>
.hero { padding: 36rpx; background: linear-gradient(125deg,#124897,#126e91); color: white; border-radius: 32rpx; font-size: 28rpx; }
.eyebrow { color: #dcedff; }
.heroTitle { font-size: 42rpx; font-weight: 700; margin: 32rpx 0 16rpx; }
.upcoming { border-top: 1px solid #ffffff44; padding: 18rpx 0; display: flex; justify-content: space-between; gap: 12rpx; }
.tiles { display: flex; flex-wrap: wrap; justify-content: space-between; }
.tile { width: 48%; margin: 0 0 22rpx; padding: 32rpx 24rpx; text-align: left; border-radius: 24rpx; color: #142b4b; background: white; font-size: 31rpx; font-weight: 600; line-height: 1.6; }
.arrow { color: #175ac5; font-size: 36rpx; }
</style>
