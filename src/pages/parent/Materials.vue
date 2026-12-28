<template>
  <view>
    <view class="sheet">
      <FilterBar compact :items="['全部学科','数学','英语']" :active="subject" @select="subject = $event" />
      <FilterBar compact :items="kinds" :active="kind" @select="kind = $event" />
      <FilterBar compact :items="months" :active="month" @select="month = $event" />
    </view>
    <view class="sheet">
      <view class="heading">学习资料 · {{ rows.length }} 份</view>
      <FileList :rows="rows" />
      <view v-if="!materials.length" class="hint">该学生暂时没有可查看的资料。</view>
      <template v-else-if="!rows.length">
        <view class="hint">没有符合筛选条件的资料。</view>
        <button @click="clear">清除筛选</button>
      </template>
    </view>
  </view>
</template>
<script setup>
import { ref, computed } from 'vue'
import { family, filterFiles } from './family.js'
import FilterBar from './FilterBar.vue'
import FileList from './FileList.vue'
const { materials } = family
const subject = ref(0)
const kind = ref(0)
const month = ref(0)
const kinds = ['全部','试卷','报告','练习']
const months = ['所有月份','12月','11月']
const rows = computed(() => filterFiles(materials.value, subject.value ? subject.value - 1 : null,
  kind.value && kinds[kind.value], month.value && months[month.value]))
function clear() {
  subject.value = kind.value = month.value = 0
}
</script>
<style scoped>
.sheet { padding:12px 15px; border-radius:18px; background:#fff; margin-bottom:13px; }
.heading { font-size:17px; font-weight:700; }
.hint { font-size:14px; margin:16px 0; color:#60728b; }
button { font-size:15px; line-height:44px; color:#2459d5; background:#edf3ff; }
</style>
