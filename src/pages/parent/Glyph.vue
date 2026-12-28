<template>
  <view :class="['glyph', name, { bare }]">
    <image :src="src" class="picture" mode="aspectFit" />
  </view>
</template>
<script setup>
import { computed } from 'vue'
const props = defineProps({ name: String, bare: Boolean, active: Boolean })
const paths = {
  home:'M3 10 12 3l9 7v10H15v-6H9v6H3Z',
  chat:'M3 4h18v14H10l-5 4v-4H3Z M8 9h8M8 13h5',
  study:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  go:'m9 6 6 6-6 6',
  back:'m15 6-6 6 6 6',
  down:'m6 9 6 6 6-6',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  doc:'M5 2h9l5 5v15H5ZM14 2v6h5M9 12h6M9 16h4',
  school:'M2 21h20M5 21V9l7-5 7 5v12M10 21v-6h4v6M12 4V1h5',
  chart:'M3 3v18h18M8 16v-4m5 4V6m5 10V9',
  swap:'M3 7h18l-4-4M21 17H3l4 4',
  check:'M4 12l5 5L20 6',
  reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  phone:'M4 3h5l1 5-3 2q2 5 7 7l2-3 5 1v5Q4 22 4 3Z',
  calendar:'M3 5h18v16H3ZM7 3v5M17 3v5M3 11h18M7 15h2m4 0h3M7 18h2',
  folder:'M2 5h8l2 3h10v12H2ZM2 11h20',
  bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4ZM10 20q2 3 4 0M12 1v2'
}
const src = computed(() => {
  const color = props.bare && !props.active ? '#637590' : '#2459d5'
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="' + color +
    '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + paths[props.name] + '"/></svg>'
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
})
</script>
<style scoped>
.glyph { display:flex; align-items:center; justify-content:center; width:36px; height:36px; border-radius:12px; background:#ebf2ff; }
.picture { width:22px; height:22px; }
.check,.study,.chat { background:#e0f6f2; }
.school,.chart { background:#fff1df; }
.doc { background:#ffede8; }
.bare { background:none; width:26px; height:26px; }
</style>
