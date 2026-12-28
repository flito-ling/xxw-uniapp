<template>
  <view class="filters" :class="{ compact }">
    <button v-for="(item, i) in items" :key="item" :class="{ chosen: i === active }"
      @click="$emit('select', i)">{{ item }}</button>
  </view>
</template>
<script setup>
defineProps({ items: Array, active: Number, compact: Boolean })
defineEmits(['select'])
</script>
<style scoped>
.filters { display:flex; border-radius:14px; padding:4px; background:#e6ecf6; margin:10px 0 14px; }
.filters button { flex:1; min-width:0; margin:0; padding:0 2px; line-height:44px; color:#526783; font-size:14px; background:transparent; border-radius:11px; }
.filters .chosen { background:#fff; color:#2459d5; font-weight:650; }
.compact { background:none; padding:0; gap:6px; flex-wrap:wrap; }
.compact button { flex:0 1 auto; background:#e8eef9; padding:0 12px; }
.compact .chosen { background:#2459d5; color:#fff; }
</style>
