<template>
 <view class="notepad">
  <view v-if="failed">笔记读取失败 <button class="link" @click="load">重试</button></view>
  <view v-else-if="!note">正在读取笔记…</view>
  <template v-else>
   <text v-if="!editing" selectable>{{note.text || '暂无文字'}}</text>
   <textarea class="note-input" v-else v-model="text" maxlength="5000" placeholder="记录思路或易错点" auto-height :disabled="busy"/>
   <view class="row">
    <button v-if="editable" class="link" :disabled="busy" @click="edit">{{editing?'保存文字':'编辑文字'}}</button>
    <button v-if="editing" class="link" :disabled="busy" @click="editing=false">取消</button>
   </view>
   <view v-if="error">{{error}}</view>
   <view v-for="a in areas" :key="a">
    <view class="caption">{{a==='page'?'题面圈画':'手写笔记'}}</view>
    <canvas :id="name(a)" :canvas-id="name(a)" class="paper" />
   </view>
   <button v-if="!editing" class="link" @click="load">刷新笔记</button>
  </template>
 </view>
</template>
<script setup>
import {computed,ref,nextTick,getCurrentInstance,onMounted} from 'vue'
import {mistakeNote} from '../api/study.js'
import {saveNote} from '../api/practice.js'
const emit=defineEmits(['saved'])
const text=ref(''),editing=ref(false),busy=ref(false),error=ref('')
const editable=computed(()=>note.value?.question_id===props.question && Number.isInteger(note.value.expected_version) && Array.isArray(note.value.strokes))
async function edit(){
 if(busy.value)return
 if(!editing.value){text.value=note.value.text;editing.value=true;return}
 busy.value=true
 try{
  note.value=await saveNote(props.ctx,props.question,note.value,text.value)
  editing.value=false;error.value=''
  emit('saved')
 }catch{error.value='保存未确认，请复制文字后取消编辑并刷新核对，避免覆盖其他设备的更新。'}
 finally{busy.value=false}
}
const props=defineProps({ctx:Object,question:[String,Number]})
const instance=getCurrentInstance().proxy
const note=ref(null),failed=ref(false)
const areas=computed(()=>['page','pad'].filter(a=>note.value?.strokes.some(s=>s.area===a)))
const name=a=>'note-'+props.question+'-'+a
async function load(){
 failed.value=false;note.value=null;error.value=''
 try{
  note.value=await mistakeNote(props.ctx,props.question)
  await nextTick()
  for(const a of areas.value){
   uni.createSelectorQuery().in(instance).select('#'+name(a)).boundingClientRect(box=>{
    if(!box||!note.value)return
    const ctx=uni.createCanvasContext(name(a),instance)
    ctx.setLineCap('round')
    ctx.setLineJoin('round')
    for(const stroke of note.value.strokes.filter(s=>s.area===a)){
      ctx.setStrokeStyle(({red:'#d74542',blue:'#2865db',yellow:'#ffc328'})[stroke.pen])
      ctx.setGlobalAlpha(stroke.pen==='yellow'?0.5:1)
      ctx.setLineWidth(stroke.pen==='yellow'?10:2)
      ctx.beginPath()
      stroke.points.forEach(([x,y],i)=>i?ctx.lineTo(x*box.width/10000,y*box.height/10000):ctx.moveTo(x*box.width/10000,y*box.height/10000))
      if(stroke.points.length===1)ctx.lineTo(stroke.points[0][0]*box.width/10000+.1,stroke.points[0][1]*box.height/10000)
      ctx.stroke()
    }
    ctx.draw()
   }).exec()
  }
 }catch{failed.value=true}
}
onMounted(load)
</script>
<style scoped>
.notepad{padding:20rpx;background:#fffcf0;white-space:pre-wrap;overflow-wrap:anywhere;border-radius:16rpx}
.paper{width:100%;height:310rpx;background:#fff}
.note-input{width:100%;min-height:120rpx}
</style>
