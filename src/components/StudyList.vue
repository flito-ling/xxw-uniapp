<template>
  <input v-model="keyword" class="search" :placeholder="questions ? '搜索题目编号或摘要' : '搜索名称'" />
  <view v-if="!questions" class="row filters">
    <picker :range="options" range-key="label" @change="filter = options[$event.detail.value].value">
      <view class="pick">{{ statusText[filter] || '全部状态' }} ▾</view>
    </picker>
    <picker v-if="ctx.key === 'practice'" :range="types" range-key="label" @change="kind = types[$event.detail.value].value">
      <view class="pick">{{ typeText[kind] || '全部类型' }} ▾</view>
    </picker>
    <button class="link" @click="load">刷新</button>
  </view>
  <PageState v-if="state" :state="state" :message="message" @retry="load" />
  <template v-else>
    <PageState v-if="!filtered.length" state="empty" :message="rows.length ? '没有匹配的记录' : '暂无记录'" />
    <view v-for="r in visible" :key="r.key" class="sheet">
      <template v-if="questions">
        <view class="row">
          <text class="tag">题号 {{ r.question_id }}</text>
          <text v-if="r.wrong_count != null" class="caption">答错 {{ r.wrong_count }} 次</text>
        </view>
        <view class="section">{{ r.title || '暂无摘要' }}</view>
        <view v-if="r.last_wrong_time" class="caption">最近答错　{{ r.last_wrong_time }}</view>
        <view class="row">
          <button v-if="ctx.can('exam:answers') && (r.exam_history_id || ctx.can('exam:history'))" class="link" @click="open(r)">
            {{ selected === r.key ? '收起题目' : '查看题目' }}
          </button>
          <button v-if="ctx.can('collection:read') && ctx.can(r.saved ? 'collection:delete' : 'collection:create')"
            :disabled="busy" class="link" @click="toggle(r)">{{ r.saved ? '取消收藏' : '收藏' }}</button>
        </view>
        <view v-if="selected === r.key && ctx.can('exam:answers') && (r.exam_history_id || ctx.can('exam:history'))" class="detail">{{ detail }}</view>
      </template>
      <template v-else>
        <view class="row">
          <text class="tag">{{ statusText[r.status] || r.status }}</text>
          <text class="caption">{{ r.participated ? '已参加' : '未参加' }}</text>
        </view>
        <view class="section">{{ r.name }}</view>
        <view class="caption">{{ typeText[r.exam_type] }}<text v-if="r.duration != null"> · {{ r.duration }} 分钟</text></view>
        <view v-if="r.start_time" class="caption">开始　{{ r.start_time }}</view>
        <button class="link" @click="open(r)">{{ selected === r.key ? '收起详情' : '查看详情' }}</button>
        <view v-if="selected === r.key" class="detail">{{ detail }}</view>
      </template>
    </view>
    <Pager :page="page" :size="size" :total="filtered.length" @change="page = $event" />
  </template>
</template>
<script setup>
import { computed, ref } from 'vue'
import { exams, book, examTypes, statusText, typeText, toggleCollection, questionText, examDetail } from '../api/study.js'
import { useTask, usePagedDetails, writeError } from '../utils/work.js'
import PageState from './PageState.vue'
import Pager from './Pager.vue'
const { ctx } = defineProps({ ctx: Object })
const questions = ['mistakes','favorites'].includes(ctx.key)
const keyword = ref(''), filter = ref(''), kind = ref(''), rows = ref([]), size = 10
const busy = ref(false)
const options = [{ value: '', label: '全部状态' }, ...Object.keys(statusText).map(value => ({ value,label: statusText[value] }))]
const types = [{ value: '', label: '全部类型' }, ...examTypes.practice.map(value => ({ value,label: typeText[value] }))]
const { state, message, run } = useTask()
const filtered = computed(() => rows.value.filter(r => {
  const text = questions ? [r.question_id,r.title].join(' ') : r.name || ''
  return text.toLowerCase().includes(keyword.value.trim().toLowerCase()) &&
    (!filter.value || filter.value === r.status) && (!kind.value || kind.value === r.exam_type)
}))
const { page, visible, selected, detail, close, expand } = usePagedDetails(filtered, [keyword,filter,kind], size)
function load() {
  close()
  return run(() => questions ? book(ctx) : exams(ctx), data => {
    const result = questions ? data : data.filter(r => examTypes[ctx.key].includes(r.exam_type))
    rows.value = result.map((r,i) => ({ ...r, key: String(r.id || r.question_id) + '-' + i }))
  })
}
function open(row) {
  return expand(row.key, () => questions ? questionText(ctx,row) : examDetail(ctx,row))
}
async function toggle(row) {
  if (busy.value) return
  busy.value = true
  try {
    await toggleCollection(ctx,row)
    await load()
  } catch (error) {
    message.value = writeError(error)
    state.value = 'error'
  } finally { busy.value = false }
}
load()
</script>
