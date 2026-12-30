<template>
  <view class="sheet">
    <view class="row"><text>{{student?'个人学情':'班级学情'}} · 近 30 天最近三场</text><button class="link" @click="load">刷新</button></view>
    <PageState v-if="state" :state="state" :message="message" @retry="load"/>
    <view v-else-if="!summary?.exam_count" class="caption">暂无可统计考试</view>
    <template v-else>
      <view class="score"><text class="caption">综合得分率</text>　{{rate(summary.score_rate)}}</view>
      <view>考试 {{summary.exam_count}} 场　{{ student ? '缺考 '+(summary.absent_count ?? '—')+' 次':'及格率 '+rate(summary.pass_rate) }}</view>
    </template>
  </view>
</template>
<script setup>
import {ref,watch} from 'vue'
import {analyses} from '../api/teaching.js'
import {useTask} from '../utils/work.js'
import PageState from './PageState.vue'
const props=defineProps({ctx:Object,group:String,student:String})
const {state,message,run}=useTask(),summary=ref()
const rate=v=>v==null?'—':(Number(v)*100).toFixed(1)+'%'
const load=()=>run(()=>analyses(props.ctx,props.student,props.group),v=>{summary.value=v.summary})
watch(()=>[props.student,props.group],load,{immediate:true})
</script>
<style scoped>
.score { font-size: 53rpx; font-weight: 700; color: #2053b5; background: #eff5ff; border-radius: 18rpx; padding: 18rpx 24rpx; margin: 20rpx 0; }
</style>
