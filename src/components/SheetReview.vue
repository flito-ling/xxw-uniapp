<template>
  <view class="sheet">
    <view class="row"><text class="section">第 {{page.page_no}} 页核对</text><button class="link" :disabled="busy" @click="emit('close')">收起</button></view>
    <view class="caption">请对照原图检查填涂结果。点选可更正，再点可清空。手写区域保留原图。</view>
    <scroll-view scroll-x>
      <image class="original" mode="widthFix" :style="{width:zoom?'200%':'100%'}" :src="image" @load="loaded=true" @error="failed=true" @click="zoom=!zoom"/>
    </scroll-view>
    <view class="caption" @click="zoom=!zoom">{{zoom?'左右滑动查看 · 点击还原':'点击原图放大'}}</view>
    <view v-if="failed" class="warning">原图加载失败，请收起后重试</view>
    <view v-for="item in items" :key="item.key" class="answer">
      <view class="row"><text>{{item.name}}</text><text class="caption">{{item.summary}}</text></view>
      <view v-if="item.editable" class="buttons">
        <button v-for="o in item.options" :key="o.label" :class="{chosen:o.chosen}" :disabled="busy" @click="toggle(item,o.id)">{{o.label}}</button>
      </view>
    </view>
    <view v-if="blocked" class="warning">存在无法判定的填涂，请联系老师核对。</view>
    <button v-else-if="page.status==='DETECTED'" class="primary" :disabled="busy || !loaded || failed" @click="emit('confirm',edits)">确认本页识别结果</button>
  </view>
</template>
<script setup>
import {computed,ref} from 'vue'
import {choices,selected,region,choiceLabel,teacherOnly} from '../api/sheet.js'
const props=defineProps({page:Object,image:String,busy:Boolean})
const emit=defineEmits(['close','confirm'])
const edits=ref({}),loaded=ref(false),failed=ref(false)
const blocked=computed(()=>!props.page.candidates?.length || props.page.candidates.some(teacherOnly))
const items=computed(()=>(props.page.candidates || []).map((c,i)=>{
  const key=region(c), ids=edits.value[key] ?? selected(c)
  const summary=teacherOnly(c)?'需老师核对':!c.bubbles?'手写区域':ids.map(id=>choiceLabel(c,id)).join('、') || '未填涂'
  return {key,ids,kind:c.kind,name:c.label || '区域 '+(i+1),summary,
    editable:props.page.status==='DETECTED' && !c.confirmed && !blocked.value,
    options:choices(c).map(id=>({id,label:choiceLabel(c,id),chosen:ids.includes(id)}))}
}))
function toggle(item,id){
  const list=item.ids
  edits.value[item.key]=list.includes(id)?list.filter(v=>v!==id):item.kind==='multiple_choice'?[...list,id]:[id]
}
const zoom=ref(false)
</script>
<style scoped>
.original{width:100%;margin:20rpx 0}
.answer{padding:20rpx 0;border-top:1px solid #e0e9f3}
.buttons{display:flex;flex-wrap:wrap;gap:14rpx;margin-top:12rpx}
.buttons button{font-size:28rpx;margin:0;min-width:90rpx;background:#eef3fa;color:#264465}
.buttons .chosen,.primary{color:white;background:#175ac5}
.primary{font-size:30rpx}
</style>
