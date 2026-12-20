<template>
  <view class="sheet">
    <view class="row">
      <button class="link" @click="move(-7)">上周</button>
      <picker mode="date" :value="day" @change="choose($event.detail.value)">
        <view class="pick">{{ day }} ▾</view>
      </picker>
      <button class="link" @click="move(7)">下周</button>
    </view>
    <view class="row">
      <button v-for="(date,i) in days" :key="date" class="day" :class="{ chosen: date === day }" @click="day = date">
        <view>{{ labels[i] }}</view><view>{{ date.slice(-2) }}</view>
        <view class="dot" :class="{ marked: dates.includes(date) }" />
      </button>
    </view>
    <view class="row"><text class="caption">圆点表示当天有课</text><button class="link" @click="choose(today())">回到今天</button></view>
  </view>
  <input v-model="term" class="search" :placeholder="ctx.key === 'timetable' ? '搜索班级、教师、学生、教室、校区或年级' : '搜索课程、班级、教师或教室'" />
  <PageState v-if="state" :state="state" :message="message" @retry="load" />
  <PageState v-else-if="!visible.length" state="empty" :message="term ? '没有匹配的课程' : '当天没有排课'" />
  <view v-for="r in visible" :key="r.id" class="sheet">
    <view class="tag">{{ r.start_time.slice(0,5) }} – {{ r.end_time.slice(0,5) }}</view>
    <view class="section">{{ r.course_name }}</view>
    <view>{{ r.class_name }}　{{ r.teacher_name || r.teacher }}</view>
    <view class="caption">{{ r.school_name }} {{ r.classroom_name }}</view>
    <view v-if="ctx.key === 'timetable'" class="caption">{{ r.grade_name }} · {{ r.size }} 人 · 第 {{ r.ordinal }} 次</view>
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
const dates = computed(() => rows.value.map(r => r.day))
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
.day { width: 14%; margin: 0; padding: 12rpx 0; border-radius: 18rpx; font-size: 28rpx; line-height: 1.7; color: #334c71; background: white; }
.dot { margin: 6rpx auto; height: 8rpx; width: 8rpx; border-radius: 50%; }
.marked { background: currentColor; }
.day.chosen { background: #175ac5; color: white; }
</style>
