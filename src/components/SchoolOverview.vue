<template>
  <view class="row filter-bar">
    <input v-if="staff" v-model="term" class="search" placeholder="搜索姓名或账号"/>
    <picker v-else mode="date" :value="day" :end="today()" @change="change($event.detail.value)">
      <view class="pick day-filter">{{day}} ▾</view>
    </picker>
    <button class="link" @click="load">刷新</button>
  </view>
  <PageState v-if="state" :state="state" :message="message" @retry="load"/>
  <PageState v-else-if="!filtered.length" state="empty" :message="staff ? (term.trim() ? '没有匹配的教职工' : '暂无教职工档案') : '当日暂无考勤单'"/>
  <template v-else-if="staff">
    <view class="roster sheet">
      <view v-for="s in filtered" :key="s.account" class="staff-row">
        <view class="row">
          <text class="staff-name">{{s.real_name || '未填写姓名'}}</text>
          <text v-if="s.account !== s.real_name" class="caption">{{s.phone && s.phone === s.account ? '电话兼账号　' : ''}}{{s.account}}</text>
        </view>
        <view v-if="s.phone && s.phone !== s.account" class="caption">电话　{{s.phone}}</view>
        <view v-if="s.email" class="caption">邮箱　{{s.email}}</view>
      </view>
    </view>
  </template>
  <template v-else>
    <view class="sheet">
      <view class="caption">已登记 {{rows.length}} 节 · 按课节累计人次</view>
      <view class="section">缺勤 {{total('absent_count')}}　请假 {{total('leave_count')}}</view>
      <view>出勤 {{total('present_count')}}　迟到 {{total('late_count')}}　补课 {{total('makeup_count')}}</view>
    </view>
    <view v-for="r in rows" :key="r.id" class="sheet">
      <view>{{r.name}} · 课节 #{{r.class_course_id}}</view>
      <view class="caption">缺勤 {{r.absent_count ?? '—'}}　请假 {{r.leave_count ?? '—'}}</view>
      <button v-if="ctx.can('attendance:detail')" class="link" @click="show(r)">{{selected===r.id?'收起':'缺勤与请假名单'}}</button>
      <template v-if="selected===r.id && ctx.can('attendance:detail')">
        <PageState v-if="task.state.value" :state="task.state.value" :message="task.message.value" @retry="detail(r)"/>
        <view v-else-if="!missing.length">本节无缺勤或请假记录</view>
        <view v-else v-for="s in missing" :key="s.student">{{s.name}}　{{statuses[s.status]}}</view>
      </template>
    </view>
  </template>
</template>
<script setup>
import {computed,ref} from 'vue'
import {attendanceDetail,history,statuses} from '../api/attendance.js'
import {staffList} from '../api/teaching.js'
import {getClassList} from '../api/school.js'
import {today} from '../utils/calendar.js'
import {useTask} from '../utils/work.js'
import PageState from './PageState.vue'
const {ctx}=defineProps({ctx:Object})
const staff=ctx.key==='staff',term=ref(''),rows=ref([]),day=ref(today()),missing=ref([]),selected=ref()
const {state,message,run}=useTask(),task=useTask()
const filtered=computed(()=>staff?rows.value.filter(r=>[r.real_name,r.account].join(' ').includes(term.value.trim())):rows.value)
function total(field){
  return rows.value.every(r=>Number.isInteger(r[field]))?rows.value.reduce((n,r)=>n+r[field],0):'—'
}
function change(v){day.value=v;load()}
function load(){
  selected.value=null
  run(async()=>{
    if(staff)return staffList(ctx)
    const [lessons,groups]=await Promise.all([history(ctx,{attendance_date:day.value}),getClassList(ctx)])
    const names=new Map(groups.map(g=>[g.id,g.class_name]))
    return lessons.filter(r=>r.attendance_date===day.value).map(r=>({...r,name:names.get(r.class_id)||'班级 #'+r.class_id}))
  },v=>{rows.value=v})
}
function show(r){if(selected.value===r.id)selected.value=null;else detail(r)}
function detail(r){
  selected.value=r.id
  task.run(()=>attendanceDetail(ctx,r),v=>{missing.value=v.filter(s=>['LEAVE','ABSENT'].includes(s.status) &&
    s.statistics_eligible!==false && s.statistics_eligible!==0)})
}
load()
</script>
<style scoped>
.day-filter { padding: 0 24rpx; background: white; border-radius: 20rpx; }
.sheet.roster { padding: 0 28rpx; }
.staff-row { padding: 28rpx 0; word-break: break-all; }
.staff-row + .staff-row { border-top: 1px solid #e7eef6; }
.staff-name { font-weight: 600; }
</style>
