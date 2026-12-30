<template>
  <view v-if="state" class="status" :class="{ empty: state === 'empty' }" role="status">
    <text>{{ message || labels[state] }}</text>
    <button v-if="state === 'error'" class="retry" @click="$emit('retry')">重新加载</button>
  </view>
</template>
<script setup>
defineProps({ state: String, message: String })
defineEmits(['retry'])
const labels = { loading: '正在加载…', empty: '暂无数据', forbidden: '当前账号无访问权限', error: '加载失败' }
</script>
<style scoped>
.status { text-align: center; padding: 32rpx 0; font-size: 30rpx; line-height: 1.6; }
.empty { color: #5b708a; background: #fff; border-radius: 24rpx; padding: 60rpx 28rpx; margin: 16rpx 0; }
.retry { color: #175ac5; background: #edf4ff; font-size: 30rpx; margin-top: 24rpx; }
</style>
