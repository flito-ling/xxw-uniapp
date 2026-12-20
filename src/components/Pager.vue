<template>
  <view v-if="total > size" class="row pager">
    <button class="link" :disabled="page <= 1" @click="change(-1)">上一页</button>
    <text class="caption">{{ page }} / {{ Math.ceil(total / size) }} · 共 {{ total }} 条</text>
    <button class="link" :disabled="page * size >= total" @click="change(1)">下一页</button>
  </view>
</template>
<script setup>
const props = defineProps({ page: Number, size: Number, total: Number })
const emit = defineEmits(['change'])
function change(delta) {
  emit('change',props.page + delta)
  uni.pageScrollTo({ scrollTop: 0, duration: 0 })
}
</script>
