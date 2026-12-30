<template>
  <view class="work">
    <view class="sheet">
      <view class="section">{{exam?.name || '整卷拍照交卷'}}</view>
      <view v-if="exam" class="caption"><text v-if="exam.start_time">{{exam.start_time}} 开始 · </text>{{exam.duration}} 分钟</view>
      <view v-if="notice" class="detail">{{notice}}</view>
      <button v-if="!ready && !done" class="link" :disabled="busy" @click="load()">重新核对状态</button>
      <button v-if="done" class="link" @click="back">返回列表</button>
    </view>
    <template v-if="ready">
      <view class="sheet">
        <view class="row"><text class="label">按页码顺序添加</text><text class="tag">已选 {{pages.length}} 页</text></view>
        <view>每张照片拍全一页，点击图片放大核对。提交后不能替换。</view>
        <view class="caption">每页 PNG 或 JPEG，最大 10 MB。离开本页将丢弃未交照片。</view>
      </view>
      <view v-for="(page,i) in pages" :key="page.key" class="sheet">
        <image class="photo" :src="page.path" mode="widthFix" @click="preview(i)"/>
        <view class="row">
          <text>第 {{i+1}} 页{{page.asset?' · 已上传':''}}</text>
          <button v-if="i" class="link" :disabled="busy" @click="move(i)">上移</button>
          <button class="link" :disabled="busy" @click="pages.splice(i,1)">移除</button>
        </view>
      </view>
      <view class="sheet">
        <button class="link pick-photo" :disabled="busy || picking" @click="choose">拍照或选图</button>
        <button class="send" :disabled="busy || picking || !pages.length" @click="confirm">确认提交 {{pages.length}} 页</button>
      </view>
    </template>
  </view>
</template>
<script setup>
import {ref,shallowRef} from 'vue'
import {onLoad,onShow,onHide,onUnload,onBackPress} from '@dcloudio/uni-app'
import {session} from '../../utils/session.js'
import {workspace,writeError} from '../../utils/work.js'
import {exams,examTypes} from '../../api/study.js'
import {canPhoto,submittedPhoto,sendPhotos,choosePicture} from '../../api/photo.js'

const picking=ref(false)
const exam=shallowRef(),pages=ref([]),notice=ref(''),ready=ref(false),busy=ref(false),done=ref(false)
let owner,feature,id,ctx,hidden=false,disposed=false,next=0
const active=()=>!disposed && !hidden && owner && session()===owner
onLoad(q=>{owner=session();feature=q.feature;id=String(q.exam)})
onShow(()=>{hidden=false;load()})
onHide(()=>{hidden=true})
onUnload(()=>{disposed=true;pages.value=[]})
onBackPress(()=>busy.value || picking.value)
function back(){uni.navigateBack()}
async function load(reason=''){
  if(busy.value||disposed)return
  busy.value=true;ready.value=false;done.value=false;notice.value='正在核对交卷状态…'
  try{
    if(!active() || !['exams','homework'].includes(feature))throw new Error('请从本人的考试或作业进入')
    ctx=await workspace(owner,'ROLE_STUDENT',feature)
    const row=(await exams(ctx)).find(r=>String(r.id)===id && examTypes[feature].includes(r.exam_type))
    if(!row || !active())throw new Error('场次或身份已变化')
    exam.value=row
    if(submittedPhoto(row)){
      done.value=true;pages.value=[];notice.value='已核对整卷照片提交成功'
    }else if(canPhoto(ctx,row)){
      ready.value=true;notice.value=reason
    }else {pages.value=[];notice.value='当前场次不允许拍照交卷，请核对权限与交卷时间'}
  }catch(e){notice.value=e.message}
  finally{busy.value=false}
}
function move(i){pages.value.splice(i-1,0,...pages.value.splice(i,1))}
function preview(i){uni.previewImage({urls:pages.value.map(p=>p.path),current:pages.value[i].path})}
async function choose(){
  if(busy.value || picking.value || !ready.value || !active())return
  picking.value=true
  try{
    const picture=await choosePicture()
    if(!picture || disposed || session()!==owner)return
    pages.value.push({key:++next,...picture})
    if(!busy.value)notice.value=''
  }catch(e){notice.value=e.message}
  finally{picking.value=false}
}
function confirm(){
  if(busy.value||picking.value||!pages.value.length||!ready.value||!active())return
  busy.value=true
  uni.showModal({title:'确认整卷交卷',content:exam.value.name+'，共 '+pages.value.length+' 页。请确认顺序、方向和清晰度。',success:async r=>{
    if(!r.confirm){busy.value=false;return}
    uni.pageScrollTo({scrollTop:0,duration:0})
    let reason='尚未查到已交记录，请核对后再操作'
    try{
      if(!active() || !await ctx.revalidate())throw new Error('身份或权限已变化，请重新核对')
      await sendPhotos(ctx,exam.value,pages.value.slice(),t=>notice.value=t,active)
    }
    catch(e){reason=writeError(e)+'。尚未确认交卷，请检查照片与网络。'}
    finally{busy.value=false}
    await load(reason)
    uni.pageScrollTo({scrollTop:0,duration:0})
  },fail:()=>{busy.value=false}})
}
</script>
<style scoped>
.sheet .section{margin:8rpx 0 14rpx}
.label{font-weight:650;font-size:32rpx}
.sheet .row{margin-bottom:14rpx}
.sheet .link.pick-photo{background:#e9f2ff;border-radius:20rpx}
.send{margin-top:18rpx;background:#175ac5;color:white;font-size:31rpx;border-radius:20rpx}
.send[disabled]{background:#eaf0f7;color:#5c6e86}
.photo{display:block;width:100%;margin-bottom:18rpx}
</style>
