<template>
  <view class="mast">
    <view>
      <view class="title">{{ ctx.profile.label }}工作台</view>
      <view class="date">{{ dateLabel }}</view>
    </view>
    <button v-if="profile" class="tile profile" @click="openFeature(ctx.role,profile.id)">
      <image class="avatar" src="/static/work/profile.svg" />{{ profile.name }}
    </button>
  </view>

  <view class="agenda">
    <view class="summary" :class="{ academic, teacher, student:ctx.student }">
      <view>今日课程<text v-if="ready && timetable" class="count">　{{ rows.length }} 节</text></view>
      <button v-if="timetable" class="tile schedule-link" @click="openFeature(ctx.role,timetable.id)">{{ timetable.name }} ›</button>
      <text v-else-if="ready" class="count">共 {{ rows.length }} 节</text>
    </view>
    <view v-if="!canSeeSchedule" class="note">暂无课表权限</view>
    <view v-else-if="loading" class="note">正在读取课表…</view>
    <view v-else-if="error" class="note">{{ error }}</view>
    <view v-else-if="!rows.length" class="note">今天没有排课</view>
    <template v-if="ready">
      <view v-for="row in (expanded ? rows : rows.slice(0,3))" :key="row.id" class="lesson">
        <view class="time">{{ row.start_time.slice(0,5) }}<view class="secondary">{{ row.end_time?.slice(0,5) }}</view></view>
        <view class="course">
          <view class="subject">{{ row.course_name }}</view>
          <view class="secondary">{{ [row.class_name,teacher ? row.classroom_name : (row.teacher_name || row.teacher)].filter(Boolean).join(' · ') }}</view>
        </view>
        <text v-if="row.attendance && ctx.can('attendance:read')" class="badge" :class="{pending: row.attendance==='待考勤'}">{{ row.attendance }}</text>
      </view>
      <button v-if="rows.length>3" class="more" @click="expanded=!expanded">{{expanded?'收起课程':'展开全部 '+rows.length+' 节'}}</button>
      <view v-if="attendanceError" class="note">{{ attendanceError }}</view>
      <view v-else-if="overview && hints.overview && ctx.can('attendance:read')" class="summary-link">
        {{ hints.overview }}<text v-if="rows.length" class="summary-detail">{{ hints.attendance }}</text>
      </view>
    </template>
    <button v-if="(error || attendanceError) && !loading" class="more" @click="load">重新加载</button>
  </view>

  <view v-if="tools.length" class="tools-title">常用功能</view>
  <view v-if="tools.length" class="tools" :class="{ paired: academic || teacher || ctx.student }">
    <button v-for="entry in tools" :key="entry.id" class="tile tool" @click="openFeature(ctx.role,entry.id)">
      <view class="symbol" :class="entry.id"><image class="glyph" :src="'/static/work/'+(icons[entry.id] || entry.id)+'.svg'" /></view>
      <view class="tool-label">{{ entry.name }}
        <view v-if="ctx.student && hints[entry.id]" class="pending-count">{{ hints[entry.id] }}</view>
        <view v-if="teacher && entry.id==='attendance' && ready && !attendanceError" class="pending-count">{{ hints.attendance }}</view>
      </view>
    </button>
  </view>
</template>
<script setup>
import { ref, reactive, computed } from 'vue'
import { openFeature } from '../utils/work.js'
import { today, parseDate } from '../utils/calendar.js'
import { lessons } from '../api/school.js'
import { exams, mistakes, examTypes } from '../api/study.js'
import { history } from '../api/attendance.js'
import { countPendingExams, countPendingMistakes } from '../utils/homeStatus.js'

const { ctx } = defineProps({ ctx: Object })
const icons = { schedule:'timetable', homework:'teaching', analysis:'overview', absences:'attendance' }
const management = ['ROLE_ROOT','ROLE_ADMINISTRATOR'].includes(ctx.role)
const attendanceError = ref('')
const expanded=ref(false)
const day = today(), rows = ref([]), hints = reactive({}), loading = ref(true), error = ref('')
async function load() {
  loading.value = true
  error.value = attendanceError.value = ''
  rows.value = []
  hints.overview = hints.attendance = ''
  let readingAttendance = false
  try {
    if (!ctx.can('schedule:read') || (!ctx.manager && !ctx.can('class:read'))) return
    rows.value = await lessons(ctx,[day],!ctx.student)
    if (!ctx.student && ctx.can('attendance:read')) {
      readingAttendance = true
      const records = ctx.manager ? await history(ctx,{attendance_date:day}) :
        (await Promise.all([...new Set(rows.value.map(r=>r.class_id))].map(class_id =>
          history(ctx,{class_id,attendance_date:day})))).flat()
      if (management) hints.overview = records.length ? '今日已登记 ' + records.length + ' 节' : '今日暂无考勤记录'
      const done = new Set(records.map(r => r.class_course_id))
      rows.value.forEach(r => { r.attendance = done.has(r.id) ? '已考勤' : '待考勤' })
      hints.attendance='待考勤 '+rows.value.filter(r=>r.attendance==='待考勤').length+' 节'
    }
  } catch (e) {
    if (readingAttendance) attendanceError.value = '考勤状态读取失败，' + e.message
    else error.value = e.message
  }
  finally { loading.value = false }
}
load()
if (ctx.student && ctx.entries.some(e => ['exams','homework'].includes(e.id))) {
  exams(ctx).then(data => {
    const ids = data.filter(e => e.participated).map(e => e.id)
    for (const key of ['exams','homework']) hints[key] = '待参加 ' + countPendingExams(data,ids,examTypes[key][0]) + ' 项'
  }).catch(() => { hints.exams = hints.homework = '状态读取失败' })
}
if (ctx.student && ctx.entries.some(e => e.id === 'mistakes')) {
  mistakes(ctx).then(data => { hints.mistakes = '待复习 ' + countPendingMistakes(data) + ' 题' })
    .catch(() => { hints.mistakes = '状态读取失败' })
}
const date = parseDate(day)
const dateLabel = (date.getMonth()+1)+'月'+date.getDate()+'日　星期'+'日一二三四五六'[date.getDay()]
const teacher = ctx.role === 'ROLE_TEACHER'
const canSeeSchedule = computed(() => ctx.can('schedule:read') && (ctx.manager || ctx.can('class:read')))
const ready = computed(() => canSeeSchedule.value && !loading.value && !error.value)
const profile = computed(() => ctx.entries.find(entry => entry.id === 'profile'))
const overview = computed(() => ctx.entries.find(entry => entry.id === 'overview'))
const academic = ctx.role === 'ROLE_ADMINISTRATOR'
const timetable = computed(() => academic && ctx.entries.find(entry => entry.id === 'timetable'))
const tools = computed(() => ctx.entries.filter(entry => entry.id !== 'profile' && entry.id !== timetable.value?.id))
</script>
<style scoped>
.mast, .summary, .lesson, .profile, .symbol { display: flex; align-items: center; }
.mast { justify-content: space-between; margin: 10rpx 4rpx 32rpx; }
.title { font-size: 44rpx; font-weight: 700; line-height: 1.4; }
.date, .secondary, .note { color: #60738e; font-size: 26rpx; line-height: 1.55; }
.date { margin-top: 6rpx; }
.profile { color: #285599; background: white; padding: 0 22rpx; margin: 0; border-radius: 48rpx; font-size: 26rpx; line-height: 86rpx; }
.avatar { width: 36rpx; height: 36rpx; margin-right: 10rpx; }
.agenda, .tools { overflow: hidden; border-radius: 30rpx; background: white; box-shadow: 0 8rpx 28rpx rgba(26,55,109,.05); }
.summary { justify-content: space-between; font-weight: 600; font-size: 34rpx; padding: 26rpx 32rpx; color: white; background: linear-gradient(115deg,#163f87,#2167d3); }
.summary.teacher { background: linear-gradient(115deg,#114579,#176f91); }
.pending-count { font-size: 24rpx; color: #56718b; }
.paired .tool-label { text-align: left; }
.summary.academic { padding: 12rpx 16rpx 12rpx 32rpx; background: linear-gradient(115deg,#134c72,#087977); }
.schedule-link { margin: 0; background: transparent; color: white; padding: 0 14rpx; font-size: 28rpx; line-height: 88rpx; }
.count { font-size: 26rpx; font-weight: 400; }
.note { text-align: center; padding: 48rpx 26rpx; font-size: 29rpx; }
.lesson { padding: 26rpx 0; margin: 0 28rpx; gap: 20rpx; line-height: 1.5; }
.lesson + .lesson, .more { border-top: 1px solid #eaf0f7; }
.time { font-size: 31rpx; font-weight: 650; color: #1d57b5; }
.time .secondary { font-weight: 400; }
.course { flex: 1; min-width: 0; border-left: 4rpx solid #dbe8fc; padding-left: 20rpx; word-break: break-all; }
.subject { font-weight: 600; font-size: 31rpx; }
.badge { flex: none; color: #097368; background: #e3f7f2; padding: 5rpx 13rpx; font-size: 24rpx; border-radius: 12rpx; }
.pending { background: #fff2dc; color: #985000; }
.more { background: white; color: #165bc1; font-size: 28rpx; line-height: 88rpx; border-radius: 0; }
.summary-link { border-top: 1px solid #edf2f8; line-height: 80rpx; display: flex; align-items: center; justify-content: space-between; padding: 0 30rpx; color: #536982; font-size: 26rpx; }
.summary-detail { color: #175ac5; }
.symbol, .glyph, .avatar, .tool-label { pointer-events: none; }
.tools-title { margin: 38rpx 4rpx 18rpx; font-weight: 650; font-size: 34rpx; }
.tools { display: flex; flex-wrap: wrap; padding: 12rpx 0; }
.tool { width: 33.33%; margin: 0; padding: 22rpx 0; background: transparent; color: #1a324f; font-size: 28rpx; line-height: 1.5; }
.symbol { margin: 0 auto 14rpx; width: 90rpx; height: 90rpx; background: #eaf2ff; border-radius: 28rpx; justify-content: center; }
.paired .tool { width: 50%; display: flex; align-items: center; padding: 26rpx 0 26rpx 24rpx; }
.paired .symbol { margin: 0 16rpx 0 0; width: 76rpx; height: 76rpx; border-radius: 24rpx; }
.glyph { width: 49rpx; height: 49rpx; }
.classes, .attendance { background: #def6f1; }
.staff { background: #fff1e0; }
.teaching, .homework { background: #f1edff; }
.summary.student { background: linear-gradient(115deg,#273e91,#5058c5); }
.absences, .practice { background: #def6f1; }
.favorites { background: #fff1d8; }
.mistakes { background: #feece8; }
</style>
