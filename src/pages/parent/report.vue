<template>
  <view v-if="report" class="parent docked">
    <view class="box">
      <view class="row"><text class="tag">{{ child.name }} · {{ teacher(report.subject) }}</text><text class="muted">12月1日 — 28日</text></view>
      <view class="title spaced">12 月{{ subjects[report.subject] }}学习报告</view>
      <view class="quote">{{ report.summary }}</view>
      <view class="title">老师总结</view><view>{{ report.comment }}</view>
    </view>
    <Skills :report="report" />
    <view class="box">
      <view class="title">下月目标</view>{{ report.goal }}
      <FileList :rows="attachments" />
      <ItemRow icon="chat" label="查看关联反馈" @open="go('feedback',report.feedback)" />
    </view>
    <view class="dock"><button class="primary" @click="go('contact',report.subject)">联系{{ teacher(report.subject) }}</button></view>
  </view>
  <Unavailable v-else />
</template>
<script setup>
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { family } from './family.js'
import { subjects } from './preview.js'
import { go, validPage } from './routes.js'
import ItemRow from './ItemRow.vue'
import FileList from './FileList.vue'
import Unavailable from './Unavailable.vue'
import Skills from './Skills.vue'
const { child, teacher } = family
const report = ref(null)
const attachments = computed(() => family.materials.value.filter(f => f.id === report.value?.file))
onLoad(q => {
  if (!validPage(q,'report')) return
  report.value = family.summaries.value.find(r => r.id === q.id)
  if (report.value) family.mark('report',q.id)
})
</script>
<style>
@import './parent.css';
</style>
