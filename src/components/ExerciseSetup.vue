<template>
  <view class="sheet">
    <button class="link" @click="toggle">{{ open?'收起设置':'新建自主练习' }}</button>
    <template v-if="open">
      <PageState v-if="state" :state="state" :message="message" @retry="load"/>
      <template v-else>
        <view class="row">
          <picker :range="subjects" range-key="name" @change="subject=subjects[$event.detail.value]"><view class="pick">{{subject?.name || '选学科'}} ▾</view></picker>
          <picker :range="grades" range-key="name" @change="grade=grades[$event.detail.value]"><view class="pick">{{grade?.name || '选年级'}} ▾</view></picker>
        </view>
        <PageState v-if="tree.state.value" :state="tree.state.value" :message="tree.message.value" @retry="lookup"/>
        <picker v-else :disabled="!nodes.length" :range="nodes" range-key="name" @change="point=nodes[$event.detail.value]">
          <view class="pick">{{point?.name || (nodes.length?'选择知识点':'暂无知识点')}} ▾</view>
        </picker>
        <picker :range="stars" @change="level=Number($event.detail.value)+1"><view class="pick">难度　{{level}} 星 ▾</view></picker>
        <button class="link" :disabled="busy || !point" @click="create">生成练习</button>
        <view class="caption">{{error}}</view>
      </template>
    </template>
  </view>
</template>
<script setup>
import { ref, watch } from 'vue'
import { exercise, subjectsAndGrades, points } from '../api/practice.js'
import { useTask, writeError } from '../utils/work.js'
import PageState from './PageState.vue'
const {ctx}=defineProps({ctx:Object})
const open=ref(false),subjects=ref([]),grades=ref([]),nodes=ref([]),subject=ref(),grade=ref(),point=ref()
const level=ref(3),stars=['1 星','2 星','3 星','4 星','5 星'],error=ref(''),busy=ref(false)
const {state,message,run}=useTask(),tree=useTask()
function toggle(){
  open.value=!open.value
  if(open.value && !subjects.value.length)load()
}
function load(){
  run(()=>subjectsAndGrades(ctx),([s,g])=>{
    subjects.value=s;grades.value=g;subject.value=s[0];grade.value=g[0]
  })
}
function lookup(){
  point.value=null
  tree.run(()=>subject.value && grade.value ? points(ctx,subject.value.id,grade.value.id):[],v=>{nodes.value=v})
}
watch([subject,grade],lookup)
async function create(){
  if(busy.value || !point.value)return
  busy.value=true;error.value=''
  try{
    const url=await exercise(ctx,subject.value.id,grade.value.id,point.value.id,level.value)
    uni.navigateTo({url})
  }catch(e){error.value=writeError(e)+'，请先核对练习记录'}
  finally{busy.value=false}
}
</script>
