<template>
  <view class="row">
    <text class="caption">仅列出缺勤、请假及关联补课</text>
    <button class="link" @click="load">刷新</button>
  </view>
  <PageState v-if="state" :state="state" :message="message" @retry="load"/>
  <PageState v-else-if="!rows.length" state="empty" message="暂无缺勤或请假记录"/>
  <template v-else>
  <view v-for="row in rows" :key="row.id" class="sheet">
    <view class="row"><text class="tag" :class="{absent:row.status==='ABSENT'}">{{ statuses[row.status] }}</text><text class="caption">考勤单 #{{ row.attendance_id }}</text></view>
    <view v-if="row.remark" class="section">{{ row.remark }}</view>
    <view class="caption">{{ row.makeup_attendance_id ? '关联补课单 #' + row.makeup_attendance_id : '暂无关联补课' }}</view>
  </view>
  </template>
</template>
<script setup>
import { ref } from 'vue'
import { absences, statuses } from '../api/attendance.js'
import { useTask } from '../utils/work.js'
import PageState from './PageState.vue'
const { ctx } = defineProps({ ctx: Object })
const rows = ref([])
const { state, message, run } = useTask()
const load = () => run(() => absences(ctx), data => { rows.value = data })
load()
</script>
<style scoped>
.tag.absent { color: #ab421e; background: #ffede5; }
.row + .caption { margin-top: 20rpx; }
</style>
