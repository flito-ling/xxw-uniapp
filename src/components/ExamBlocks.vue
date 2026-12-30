<template>
  <view v-if="error" class="warning" @click.stop="load">{{ error }} · 点击重试</view>
  <view v-else-if="loading" class="caption">正在读取题图…</view>
  <view v-else class="blocks">
    <rich-text :nodes="html"/>
    <text v-if="urls.length" class="zoom" @click.stop="preview">放大图片 ↗</text>
  </view>
</template>
<script setup>
import { ref, inject, watch, onUnmounted } from 'vue'
import 'katex/dist/katex.min.css'
import { renderBlocks, assetIds } from '../utils/blocks.js'
const props = defineProps({ blocks: Array, scope: { type: String, default: 'BODY' } })
const source = inject('examImage')
const html = ref(''), loading = ref(false), error = ref(''), urls = ref([])
let version = 0
onUnmounted(() => { version++ })
watch(() => props.blocks, load, { immediate: true })
async function load() {
  const seq = ++version
  loading.value = true
  error.value = ''
  try {
    const ids = assetIds(props.blocks)
    const images = await Promise.all(ids.map(id => source(id,props.scope)))
    if (seq !== version) return
    urls.value = images
    html.value = renderBlocks(props.blocks,Object.fromEntries(ids.map((id,i) => [id,images[i]])))
  } catch {
    if (seq === version) error.value = '题面加载失败'
  } finally {
    if (seq === version) loading.value = false
  }
}
function preview() { uni.previewImage({ urls: urls.value }) }
</script>
<style>
.blocks { overflow-x:auto; white-space:pre-wrap; line-height:1.85; }
.zoom { color:#175ac5; font-size:26rpx; }
.warning { color:#a63c17; padding:16rpx 0; }
</style>
