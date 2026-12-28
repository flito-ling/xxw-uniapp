<template>
  <view class="skills">
    <view class="label">知识点表现</view>
    <view class="hint">本月已批改题目 · 正确率</view>
    <view v-for="item in report.skills" :key="item[0]" class="space">
      <view class="pair"><text>{{ item[0] }}</text><text>{{ item[1] }}%</text></view>
      <view class="track"><view class="bar" :class="{ weak:item[1] < 80 }" :style="{ width:item[1]+'%' }"></view></view>
    </view>
    <view class="hint space">老师建议 · {{ report.goal }}</view>
    <button @click="go('file',report.practice)">打开专项练习 ›</button>
  </view>
</template>
<script setup>
import { go } from './routes.js'
defineProps({ report: Object })
</script>
<style scoped>
.skills { background:#fff; border-radius:18px; padding:15px; margin-bottom:14px; }
.label { font-size:17px; font-weight:700; }
.hint { font-size:14px; color:#526783; }
.space { margin-top:14px; }
.pair { display:flex; justify-content:space-between; font-size:14px; }
.track { background:#edf3ff; border-radius:10px; margin-top:6px; overflow:hidden; }
.bar { height:8px; background:#3173e5; }
.weak { background:#db8326; }
button { color:#2459d5; text-align:left; font-size:14px; line-height:44px; background:transparent; padding:0; }
</style>
