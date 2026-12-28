<template>
  <view class="unavailable">
    <view>内容不可用，请返回首页核对当前孩子。</view>
    <button class="action" @click="home">返回首页</button>
  </view>
</template>
<script setup>
import { home } from './routes.js'
</script>
<style scoped>
.unavailable { padding:48px 20px; text-align:center; font-size:15px; }
</style>
