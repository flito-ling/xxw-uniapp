<template>
  <view class="sheet calendar">
    <view class="row">
      <button class="link" @click="move(-7)">上周</button>
      <picker mode="date" :value="day" @change="choose($event.detail.value)">
        <view class="pick date-select">{{ day }} ▾</view>
      </picker>
      <button class="link" @click="move(7)">下周</button>
    </view>
    <view class="row">
      <button v-for="(date,i) in days" :key="date" class="day" :class="{ chosen: date === day }" @click="day = date">
        <view>{{ labels[i] }}</view><view>{{ date.slice(-2) }}</view>
        <view class="dot" :class="{ marked: dates.has(date) }" />
      </button>
    </view>
    <view class="row"><text class="caption">{{ state ? '圆点表示当天有课' : '本周有课 ' + dates.size + ' 天' }}</text><button class="link" @click="choose(today())">回到今天</button></view>
  </view>
  <input v-model="term" class="search" :placeholder="ctx.key === 'timetable' ? '搜索班级、教师、学生、教室、校区或年级' : '搜索课程、班级、教师或教室'" />
  <PageState v-if="state" :state="state" :message="message" @retry="load" />
  <PageState v-else-if="!visible.length" state="empty" :message="term ? '没有匹配的课程' : '当天没有排课'" />
  <view v-for="r in visible" :key="r.id" class="sheet lesson">
    <view class="row lesson-header">
      <text class="course-name">{{ r.course_name }}</text>
      <text class="tag period">{{ r.start_time.slice(0,5) }} – {{ r.end_time?.slice(0,5) }}</text>
    </view>
    <view>{{ [r.class_name,r.teacher_name || r.teacher].filter(Boolean).join(' · ') }}</view>
    <view class="caption">{{ r.school_name }} {{ r.classroom_name }}</view>
    <view v-if="ctx.key === 'timetable'" class="caption">{{ [r.grade_name,r.size + ' 人',r.ordinal != null ? '第 ' + r.ordinal + ' 次' : ''].filter(Boolean).join(' · ') }}</view>
  </view>
</template>
<script setup>
import { ref, computed } from 'vue'
import PageState from './PageState.vue'
import { useTask } from '../utils/work.js'
import { week, offset, today } from '../utils/calendar.js'
import { lessons } from '../api/school.js'
const { ctx } = defineProps({ ctx: Object })
const labels = ['一','二','三','四','五','六','日']
const day = ref(today()), term = ref(''), rows = ref([])
const days = computed(() => week(day.value))
const dates = computed(() => new Set(rows.value.map(r => r.day).filter(day => days.value.includes(day))))
const visible = computed(() => rows.value.filter(r => r.day === day.value &&
  [r.course_name,r.class_name,r.teacher_name,r.teacher,r.classroom_name,r.school_name,r.grade_name,r.members].join(' ').includes(term.value.trim())))
const { state, message, run } = useTask()
function load() {
  rows.value = []
  run(() => lessons(ctx,days.value), data => { rows.value = data })
}
function choose(value) { day.value = value; load() }
function move(delta) { choose(offset(day.value,delta)) }
load()
</script>
<style scoped>
.sheet.calendar { padding: 12rpx 22rpx 6rpx; }
.date-select { font-size: 32rpx; color: #172f51; }
.lesson-header { margin-bottom: 14rpx; }
.course-name { font-size: 34rpx; font-weight: 650; word-break: break-all; }
.period { flex: none; }
.lesson .caption { margin-top: 6rpx; }
.day { width: 14%; margin: 0; padding: 12rpx 0; border-radius: 18rpx; font-size: 28rpx; line-height: 1.7; color: #334c71; background: white; }
.dot { margin: 6rpx auto; height: 8rpx; width: 8rpx; border-radius: 50%; }
.marked { background: currentColor; }
.day.chosen { background: #175ac5; color: white; }
</style>
