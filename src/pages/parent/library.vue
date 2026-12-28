<template>
  <view class="parent">
    <template v-if="list">
      <view class="title">{{ child.name }} · 学习资料</view>
      <Materials />
    </template>
    <template v-else-if="file">
      <view class="muted">{{ child.name }} / {{ file.title }}.pdf</view>
      <view class="box paper spaced">
        <view class="title">{{ file.title }}</view>
        <view class="muted">{{ child.name }} · {{ teacher(file.subject) }} · {{ file.date }}</view>
        <view class="rule"></view>
        <text class="content">{{ file.content }}</text>
      </view>
      <view class="muted">样例内容 · 非真实 PDF</view>
      <button class="primary light spaced" @click="back">返回上一页</button>
    </template>
    <Unavailable v-else />
  </view>
</template>
<script setup>
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { family } from './family.js'
import { validPage } from './routes.js'
import Unavailable from './Unavailable.vue'
import Materials from './Materials.vue'
const { child, teacher } = family
const list = ref(false)
const file = ref(null)
onLoad(q => {
  if (!validPage(q,'library')) return
  list.value = q.view === 'library'
  if (!list.value) {
    file.value = family.materials.value.find(x => x.id === q.id)
    const report = family.summaries.value.find(x => x.file === file.value?.id)
    if (report) family.mark('report',report.id)
  }
})
function back() { uni.navigateBack() }
</script>
<style>
@import './parent.css';
.parent .paper { min-height:370px; border-radius:5px; padding:25px 20px; }
.paper .content { white-space:pre-wrap; line-height:2; }
</style>
