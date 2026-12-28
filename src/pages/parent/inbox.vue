<template>
  <view class="parent">
    <template v-if="view === 'inbox'">
      <view class="row"><text class="title">{{ child.name }}</text><text class="muted">{{ unread }} 条未读</text></view>
      <FilterBar :items="['全部','未读','学习','教务']" :active="filter" @select="filter = $event" />
      <view class="box">
        <view v-if="!visible.length" class="empty">这里暂时没有消息</view>
        <ItemRow v-for="m in visible" :key="m.id" :icon="icons[m.target]" :label="m.title"
          :dot="!seen(m.target,m.key)" :note="m.date + ' · ' + m.type" @open="go(m.target,m.key)" />
      </view>
      <view class="muted">查看对应内容后标为已读，反馈回执需单独确认。</view>
    </template>
    <view v-else-if="view === 'notice'" class="box">
      <view class="tag">中心校区</view>
      <view class="title spaced">元旦放假安排</view><view class="muted">教务处 · 2026年12月28日</view>
      <view class="quote">1 月 1 日至 1 月 3 日校区休息，1 月 4 日起恢复正常教学。</view>
      <view>12 月 31 日英语课照常上课。假期期间有排课疑问，请联系教务。</view>
      <button class="primary spaced" @click="go('week')">查看本周课表</button>
      <button class="primary light spaced" @click="go('school')">联系教务</button>
    </view>
    <Unavailable v-else />
  </view>
</template>
<script setup>
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { family } from './family.js'
import { validPage, go } from './routes.js'
import ItemRow from './ItemRow.vue'
import FilterBar from './FilterBar.vue'
import Unavailable from './Unavailable.vue'
const { child, inbox, unread, seen } = family
const icons = { notice:'school', lesson:'calendar', report:'study', hours:'clock', feedback:'chat' }
const view = ref('')
const filter = ref(0)
const visible = computed(() => inbox.value.filter(m => {
  if (filter.value === 1) return !seen(m.target,m.key)
  if (filter.value === 2) return m.type === '学习'
  if (filter.value === 3) return m.type !== '学习'
  return true
}))
onLoad(q => {
  if (!validPage(q,'inbox') || (q.view === 'notice' && q.id !== 'holiday')) return
  view.value = q.view
  if (q.view === 'notice') family.mark('notice',q.id)
})
</script>
<style>
@import './parent.css';
</style>
