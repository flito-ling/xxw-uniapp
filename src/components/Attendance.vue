<template>
  <view v-if="!mode">
    <view class="row tabs">
      <button class="link" :class="{ muted: past }" @click="switchTab(false)">今日点名</button>
      <button class="link" :class="{ muted: !past }" @click="switchTab(true)">历史考勤</button>
      <button class="link" @click="load()">刷新</button>
    </view>
    <picker v-if="past" mode="date" :value="day" :end="today()" @change="choose($event.detail.value)">
      <view class="pick">{{ day }} ▾</view>
    </picker>
  </view>
  <button v-else class="link" :disabled="busy" @click="back">‹ 返回课节</button>
  <view v-if="notice" class="detail">{{ notice }}</view>
  <PageState v-if="state" :state="state" :message="message" @retry="back" />
  <PageState v-else-if="(mode === 'draft' && !ctx.can('attendance:start')) || (mode === 'detail' && !ctx.can('attendance:detail'))" state="forbidden" />
  <template v-else-if="!mode">
    <PageState v-if="!items.length" state="empty" :message="past ? '当天没有考勤记录' : '今日暂无授课安排'" />
    <view v-for="r in items" :key="r.key" class="sheet">
      <view class="row">
        <text class="tag">{{ r.day }}　{{ r.start_time?.slice(0,5) }}</text>
        <text class="caption">{{ r.saved ? '已登记' : '待考勤' }}</text>
      </view>
      <view class="section">{{ r.course_name }}</view>
      <view class="caption">{{ r.class_name }}</view>
      <view v-if="r.saved" class="caption">已考勤 · 出勤 {{ r.saved.present_count }} · 缺勤 {{ r.saved.absent_count }}</view>
      <button v-if="r.saved ? ctx.can('attendance:detail') : ctx.can('attendance:start')" class="link attendance-action" @click="open(r)">
        {{ r.saved ? '查看明细' : '开始点名' }}
      </button>
      <text v-else class="caption">暂无操作权限</text>
    </view>
  </template>
  <template v-else>
    <view class="section">{{ lesson.class_name }} · {{ lesson.course_name }}</view>
    <PageState v-if="!rows.length" state="empty" message="暂无学生记录" />
    <view v-for="r in rows" :key="r.student" class="sheet">
      <view class="row"><text>{{ r.name }}</text><text class="tag">{{ statuses[r.status] || r.status }}</text></view>
      <view class="caption">{{ r.student }}</view>
      <template v-if="mode === 'draft' && r.status !== 'SUSPENDED'">
        <view class="row">
          <button v-for="s in options" :key="s" class="mark" :disabled="busy"
            :class="{ chosen: r.status === s }" @click="r.status = s">{{ statuses[s] }}</button>
        </view>
        <input v-model="r.remark" :disabled="busy" class="remark" placeholder="添加备注（可选）" />
      </template>
      <view v-else-if="r.remark" class="caption">{{ r.remark }}</view>
    </view>
    <button v-if="mode === 'draft' && rows.length" class="action" :loading="busy" :disabled="busy" @click="confirm">
      提交考勤（{{ rows.length }} 人）
    </button>
  </template>
</template>
<script setup>
import { inject, onBeforeUnmount, ref } from 'vue'
import { useTask, writeError } from '../utils/work.js'
import { today } from '../utils/calendar.js'
import { lessons, myClasses } from '../api/school.js'
import { history, attendanceDetail, statuses, draft, submit, buildAttendanceCheckPayload, now } from '../api/attendance.js'
import PageState from './PageState.vue'
const { ctx } = defineProps({ ctx: Object })
const options = ['PRESENT','LATE','LEAVE','ABSENT']
const { state, message, run } = useTask()
const day = ref(today()), past = ref(false), mode = ref(''), busy = ref(false), notice = ref('')
const items = ref([]), rows = ref([]), lesson = ref(null)
let start
const suspended = inject('attendanceDraft')
let disposed = false
onBeforeUnmount(() => {
  disposed = true
  if (mode.value !== 'draft' || busy.value || !ctx.accessible || !ctx.can('attendance:start')) return
  const edits = new Map(rows.value.map(({ student, status, remark }) => [student,{ status, remark }]))
  suspended.value = { lesson: lesson.value, start, edits }
})
function switchTab(value) { past.value = value; choose(today()) }
function choose(value) { day.value = value; back() }
function back() { notice.value = ''; mode.value = ''; load() }
async function find(date, previous) {
  const courses = await lessons(ctx,[date],true,previous)
  const groups = previous ? await myClasses(ctx) : courses
  const classes = new Map(groups.map(c => [previous ? c.id : c.class_id,c.class_name]))
  const records = []
  for (const class_id of classes.keys()) {
    records.push(...await history(ctx,{ class_id, attendance_date: date }))
  }
  if (previous) return records.map(saved => {
    const r = courses.find(item => item.id === saved.class_course_id)
    return { saved, key: saved.id, day: date, class_name: classes.get(saved.class_id),
      course_name: r?.course_name || '课程编号 ' + saved.course_id, start_time: r?.start_time }
  })
  return courses.map(r => ({ ...r, key: r.id, saved: records.find(a => a.class_course_id === r.id) }))
}
async function load(uncertain = null) {
  if (!past.value) day.value = today()
  await run(() => find(day.value,past.value), data => {
    items.value = data
    if (uncertain && data.some(r => r.id === uncertain.id && r.day === uncertain.day && r.saved)) {
      notice.value = '该课节已有考勤记录，请核对明细'
    }
  })
  if (disposed || state.value || !suspended.value) return
  const snapshot = suspended.value
  suspended.value = null
  const old = snapshot.lesson
  const row = items.value.find(r => r.day === old.day && r.id === old.id &&
    r.class_id === old.class_id && r.course_id === old.course_id)
  if (row && !row.saved && ctx.can('attendance:start')) open(row,snapshot)
  else notice.value = '课节或考勤状态已变更，未恢复草稿'
}
function open(row,snapshot) {
  lesson.value = row
  run(() => row.saved ? attendanceDetail(ctx,row.saved) : draft(ctx,buildAttendanceCheckPayload(row,day.value)),
    data => {
      rows.value = data
      start = now()
      mode.value = row.saved ? 'detail' : 'draft'
      if (snapshot) {
        const sameRoster = data.length === snapshot.edits.size && data.every(r => {
          const edit = snapshot.edits.get(r.student)
          return edit && (edit.status === 'SUSPENDED') === (r.status === 'SUSPENDED')
        })
        if (sameRoster) {
          for (const r of data) Object.assign(r,snapshot.edits.get(r.student))
          start = snapshot.start
          notice.value = '已恢复本节课的点名草稿，请核对后提交'
        } else notice.value = '学生名单已变更，请重新点名'
      }
      uni.pageScrollTo({ scrollTop: 0, duration: 0 })
    })
}
function confirm() {
  if (busy.value) return
  busy.value = true
  const summary = [...options,'SUSPENDED'].map(s =>
    statuses[s] + ' ' + rows.value.filter(r => r.status === s).length).join('，')
  uni.showModal({
    title: '确认提交考勤', content: summary, confirmText: '提交',
    fail() { busy.value = false },
    async success(result) {
      if (disposed || !result.confirm) { busy.value = false; return }
      let uncertain = null
      let keepDraft = false
      try {
        await submit(ctx,buildAttendanceCheckPayload(lesson.value,day.value),start,rows.value)
        notice.value = '已提交考勤'
      } catch (error) {
        notice.value = writeError(error)
        if (error.code === 400 || error.code === 429) keepDraft = true
        else if (['timeout','network','format'].includes(error.kind) || error.code >= 500) uncertain = lesson.value
      } finally {
        busy.value = false
        if (!disposed && !keepDraft) {
          mode.value = ''
          load(uncertain)
        }
        if (!disposed) uni.pageScrollTo({ scrollTop: 0, duration: 0 })
      }
    }
  })
}
load()
</script>
<style scoped>
.sheet .attendance-action { background: #e9f2ff; font-weight: 600; margin-top: 20rpx; border-radius: 18rpx; }
.mark { margin: 12rpx 0; padding: 0; width: 23%; font-size: 27rpx; line-height: 44px; background: #edf3fb; color: #324d72; }
.chosen { color: white; background: #175ac5; }
.remark { min-height: 44px; border-top: 1px solid #edf3fb; font-size: 28rpx; }
.tabs { padding: 8rpx; background: white; border-radius: 24rpx; margin-bottom: 24rpx; }
.tabs .link { flex: 1; padding: 0; border-radius: 18rpx; }
.tabs .link:not(.muted):first-child, .tabs .link:not(.muted):nth-child(2) { background: #e8f1ff; font-weight: 600; }
.tabs .link.muted { color: #536683; }
</style>
