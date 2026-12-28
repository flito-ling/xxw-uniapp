<template>
  <view>
    <ItemRow v-for="f in rows" :key="f.id" icon="doc" :label="f.title + '.pdf'"
      :note="subjects[f.subject] + ' · ' + f.date + ' · 预览'" @open="go('file',f.id)" />
  </view>
</template>
<script setup>
import { subjects } from './preview.js'
import { go } from './routes.js'
import ItemRow from './ItemRow.vue'
defineProps({ rows: Array })
</script>
