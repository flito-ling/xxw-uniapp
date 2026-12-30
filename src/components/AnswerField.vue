<template>
  <view class="field">
    <view class="caption">{{ teacher?'学生作答 · ':'' }}{{ names[response.kind] }}{{ locked && !teacher ? ' · 只读' : '' }}</view>
    <view v-for="(o,i) in response.options" :key="o.option_id" class="choice"
      :class="{ chosen: selected.includes(o.option_id) }" @click="choose(o.option_id)">
      <text>{{ letters[i] }}</text><ExamBlocks :blocks="o.blocks"/>
    </view>
    <view v-if="response.kind === 'boolean'" class="row">
      <button v-for="choice in binary" :key="choice.label" class="choice"
        :class="{chosen: answer.value === choice.value}" @click="change({value:choice.value})">{{ choice.label }}</button>
    </view>
    <view v-if="paperPhoto" class="caption">作答见整卷照片</view>
    <view v-if="!paperPhoto && response.kind === 'blanks' && !answer.asset_ids?.length">
      <input v-for="(blank,i) in response.blanks" :key="blank.blank_id" class="entry" :disabled="locked"
        :placeholder="'第 ' + (i+1) + ' 空'" :value="answer.values?.[blank.blank_id] || ''"
        :maxlength="-1" @input="fill(blank.blank_id,$event.detail.value)"/>
    </view>
    <view v-if="response.kind==='text' && !paperPhoto && locked">
      <view v-if="answer.text" class="written">{{answer.text}}</view>
      <view v-else-if="!pictures.length" class="caption">未填写</view>
    </view>
    <textarea v-else-if="response.kind === 'text' && !paperPhoto" class="entry" auto-height :disabled="locked" maxlength="50000"
      :value="answer.text || ''" placeholder="输入作答过程" @input="text($event.detail.value)"/>
    <view v-for="(p,i) in pictures" :key="p.asset">
      <AnswerImage :asset="p.asset" :strokes="p.strokes"/>
      <button v-if="!locked && response.kind==='text'" class="link" @click="remove(p.asset)">移除第 {{i+1}} 张</button>
    </view>
    <view v-if="pending" class="detail">
      <image class="preview" mode="widthFix" :src="pending.path" @click="preview"/>
      <view class="caption">请核对本小问的照片，上传并保存后才计入答案。</view>
      <view v-if="pending.error" class="warning">{{pending.error}}</view>
      <view class="row">
        <button class="link" :disabled="uploading" @click="emit('discard')">取消添加</button>
        <button class="link" :disabled="uploading || !canAttach" @click="emit('attach')">{{uploading?'上传中…':pending.error?'重新上传':'上传并保存'}}</button>
      </view>
    </view>
    <button v-else-if="response.kind==='text' && canAttach && !locked" class="add" :disabled="pictures.length>=10" @click="emit('pick')">拍照或选图　{{pictures.length}} / 10</button>
    <button v-if="!locked && response.kind === 'boolean'" class="link" @click="change({value:null})">清空选择</button>
    <view v-if="grade" class="mark">{{ grade.status === 'MARKED' ? '得分 ' + grade.score + ' / ' + max : '待批改' }}　{{ grade.feedback }}</view>
    <view v-if="solution" class="detail">
      <text>参考答案　{{ reference }}</text>
      <ExamBlocks :blocks="solution.answer?.blocks" scope="SOLUTION"/>
      <view v-for="b in response.blanks" :key="b.blank_id">
        <ExamBlocks :blocks="solution.answer?.values?.[b.blank_id]" scope="SOLUTION"/>
      </view>
      <view v-if="solution.analysis?.length">解析</view>
      <ExamBlocks :blocks="solution.analysis" scope="SOLUTION"/>
    </view>
  </view>
</template>
<script setup>
import { computed } from 'vue'
import ExamBlocks from './ExamBlocks.vue'
import AnswerImage from './AnswerImage.vue'
const props = defineProps({ response:Object, answer:{type:Object,default:()=>({})}, locked:Boolean,
  teacher:Boolean, paperPhoto:Boolean, canAttach:Boolean, pending:Object, uploading:Boolean, grade:Object, max:[Number,String], solution:Object, annotations:Array })
const emit = defineEmits(['edit','pick','attach','discard'])
function preview(){ uni.previewImage({urls:[props.pending.path]}) }
function remove(asset){
  change({text:props.answer.text || '',asset_ids:props.answer.asset_ids.filter(id=>id!==asset)})
}
const names = { single_choice:'单选', multiple_choice:'多选', boolean:'判断', text:'简答', blanks:'填空' }
const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const binary = [{label:'正确',value:true},{label:'错误',value:false}]
const selected = computed(() => props.answer.option_ids || [])
const pictures = computed(() => (props.answer.asset_ids || []).map(asset => ({
  asset,strokes:props.annotations?.find(a=>a.asset_id===asset)?.strokes
})))
const reference = computed(() => {
  const answer = props.solution?.answer
  if (answer?.kind === 'boolean') return answer.value ? '正确' : '错误'
  return (answer?.option_ids || []).map(id => letters[props.response.options.findIndex(o => o.option_id === id)]).join('、')
})
function change(data) {
  if (!props.locked) emit('edit',{ kind:props.response.kind, ...data })
}
function choose(id) {
  const ids = selected.value
  change({ option_ids: ids.includes(id) ? ids.filter(x => x !== id) :
    props.response.kind === 'single_choice' ? [id] : [...ids,id] })
}
function fill(id,value) {
  change({ values: { ...props.answer.values, [id]:value } })
}
function text(value) { change({ text:value, asset_ids:props.answer.asset_ids || [] }) }
</script>
<style scoped>
.add { background:#e5efff; color:#154ea8; font-size:28rpx; margin:16rpx 0; }
.preview { width:100%; border-radius:12rpx; }
.field { margin:20rpx 0; }
.written{white-space:pre-wrap;padding:14rpx 18rpx;margin:10rpx 0 14rpx;border-radius:14rpx;background:#f4f7fb}
.choice,.entry { box-sizing:border-box; display:flex; align-items:center; gap:20rpx; width:100%; min-height:88rpx; margin:14rpx 0; padding:18rpx; background:#f4f7fb; border:1px solid #dae4f1; border-radius:16rpx; font-size:30rpx; line-height:1.6; white-space:normal; }
.choice { justify-content:flex-start; }
.chosen { background:#e5efff; border-color:#175ac5; color:#154ea8; }
.mark { color:#10645d; }
</style>
