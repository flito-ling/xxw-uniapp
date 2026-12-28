<template>
  <button class="entry" @click="$emit('open')">
    <Glyph v-if="icon" :name="icon" />
    <view class="body">
      <view class="label"><text v-if="dot" class="dot"></text>{{ label }}</view>
      <view v-if="note" class="note">{{ note }}</view>
    </view>
    <text v-if="value" class="value">{{ value }}</text>
    <text class="arrow">›</text>
  </button>
</template>
<script setup>
import Glyph from './Glyph.vue'
defineProps({ icon: String, label: String, note: String, value: String, dot: Boolean })
defineEmits(['open'])
</script>
<style scoped>
.entry { border-radius:0; display:flex; align-items:center; gap:10px; padding:12px 0; width:100%; margin:0; text-align:left; background:transparent; font-size:15px; line-height:1.55; color:#172d4b; }
.body { flex:1; min-width:0; overflow-wrap:anywhere; }
.label { font-weight:600; }
.note,.arrow { color:#60728b; font-size:13px; }
.arrow { font-size:20px; }
.dot { display:inline-block; background:#e34c32; width:8px; height:8px; margin-right:7px; border-radius:50%; }
.value { color:#2459d5; font-size:14px; }
</style>
