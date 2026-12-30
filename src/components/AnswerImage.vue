<template>
  <view v-if="error" class="warning" @click="load">{{error}} · 点击重试</view>
  <view v-else-if="!url" class="caption">正在读取答卷图片…</view>
  <template v-else>
    <scroll-view scroll-x>
      <view class="frame" :style="{width:zoom?'200%':'100%'}" @click="zoom=!zoom">
        <image :src="url" mode="widthFix" @load="measure" @error="error='答卷图片加载失败'"/>
        <image v-if="overlay && show" class="overlay" :src="overlay" mode="scaleToFill" @error="inkError=true"/>
      </view>
    </scroll-view>
    <view class="row">
      <text class="caption" @click="zoom=!zoom">{{zoom?'恢复大小':'点击图片放大'}}</text>
      <text v-if="inkError" class="warning">批注加载失败，请用电脑查看</text>
      <button v-else-if="overlay" class="link" @click="show=!show">{{show?'隐藏批注':'显示批注'}}</button>
    </view>
  </template>
</template>
<script setup>
import {inject,ref,watch,onUnmounted} from 'vue'
import {inkUrl} from '../utils/ink.js'
const props=defineProps({asset:String,strokes:Array,scope:{type:String,default:'ANSWER'}})
const source=inject('examImage')
const url=ref(''),error=ref(''),ratio=ref(0),zoom=ref(false),show=ref(true)
const inkError=ref(false),overlay=ref('')
let version=0
async function load(){
  const seq=++version
  error.value=url.value='';ratio.value=0;zoom.value=false
  try{
    const data=await source(props.asset,props.scope)
    if(seq===version)url.value=data
  }catch{if(seq===version)error.value='答卷图片读取失败'}
}
function measure(e){ratio.value=e.detail.height/e.detail.width}
watch(()=>props.asset,load,{immediate:true})
watch([ratio,()=>props.strokes],()=>{
  inkError.value=false;overlay.value='';show.value=true
  if(ratio.value && props.strokes?.length){
    try{overlay.value=inkUrl(props.strokes,ratio.value)}catch{inkError.value=true}
  }
},{flush:'sync'})
onUnmounted(()=>{version++})
</script>
<style scoped>
.frame{position:relative}
.frame image{display:block;width:100%}
.frame .overlay{position:absolute;left:0;top:0;height:100%;pointer-events:none}
.warning{color:#973918}
</style>
