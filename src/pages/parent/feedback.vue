<template>
  <view v-if="exam" class="parent docked">
    <view class="box">
      <view class="row"><text class="tag">{{ child.name }} · {{ teacher(exam.subject) }}</text><text class="muted">{{ exam.date }} · 已读</text></view>
      <view class="title spaced">{{ exam.title }}</view>
      <view class="row"><text class="num">{{ exam.score }} / 100</text>
        <text v-if="exam.previous" class="tag green">较上次 +{{ exam.score - exam.previous }} 分</text>
        <text v-else class="tag green">得分率 {{ exam.score }}%</text>
      </view>
      <view class="rule"></view>
      <view class="title">老师点评</view>{{ exam.comment }}
      <view class="quote">
        <view>掌握较好　{{ exam.strong }}</view>
        <view>需要巩固　{{ exam.weak }}</view>
      </view>
      <view class="title">下一步怎么练</view>{{ exam.practice }}
      <view class="quote"><view class="bold">家长配合</view>{{ exam.family }}</view>
    </view>
    <view class="box">
      <view class="title">反馈文件 · {{ attachments.length }}</view><FileList :rows="attachments" />
    </view>
    <view class="box">
      <ItemRow v-if="report" icon="study" label="关联学习报告" :note="'12 月 · '+subjects[exam.subject]" @open="go('report',report.id)" />
      <ItemRow icon="chat" :label="'联系'+teacher(exam.subject)" note="通过微信继续沟通" @open="go('contact',exam.subject)" />
    </view>
    <view class="dock">
      <view v-if="status" class="row"><text class="tag green">回执 · {{ status }}</text>
        <button class="link" @click="go('contact',exam.subject)">联系{{ teacher(exam.subject) }} ›</button>
      </view>
      <view v-else class="pair">
        <button class="primary light" @click="reply(true)">希望沟通</button>
        <button class="primary" @click="reply(false)">已了解反馈</button>
      </view>
    </view>
  </view>
  <Unavailable v-else />
</template>
<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { family } from './family.js'
import { subjects } from './preview.js'
import { go, validPage, hint } from './routes.js'
import ItemRow from './ItemRow.vue'
import FileList from './FileList.vue'
import Unavailable from './Unavailable.vue'
const { child, teacher } = family
const exam = ref(null)
const status = computed(() => family.receipt(exam.value?.id))
const attachments = computed(() => family.materials.value.filter(f => exam.value?.files.includes(f.id)))
const report = computed(() => family.summaries.value.find(r => r.subject === exam.value?.subject))
onLoad(q => {
  if (!validPage(q,'feedback')) return
  exam.value = family.exams.value.find(e => e.id === q.id)
  if (exam.value) family.mark('feedback',q.id)
})
let busy = false
function reply(contact) {
  if (busy || status.value) return
  busy = true
  uni.showModal({
    title: contact ? '希望与老师沟通？' : '确认已了解反馈？',
    content: exam.value.title + '。仅模拟回执，不会发送真实消息。',
    confirmText: contact ? '请求沟通' : '确认了解',
    success(res) {
      if (res.confirm && family.confirm(exam.value.id, contact ? '希望沟通' : '已确认')) hint('已记录演示回执')
    },
    complete() { busy = false }
  })
}
</script>
<style>
@import './parent.css';
</style>
