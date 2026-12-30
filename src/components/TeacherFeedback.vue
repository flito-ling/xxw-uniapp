<template>
  <view>
    <button class="link" :disabled="busy" @click="open">{{expanded?'收起反馈':'考后反馈'}}</button>
    <view v-if="expanded" class="detail">
      <view>{{row.real_name || row.student}} · {{row.total_score}} 分</view>
      <view v-if="notice">{{notice}}</view>
      <button v-if="!status" class="link" :disabled="busy" @click="load">重新核对</button>
      <template v-else-if="status.id">
        <view>{{status.body}}</view>
        <view v-if="status.withdrawn">已撤回</view>
        <template v-else>
          <view>已发布 · 当前绑定 {{status.receipts.length}} 位</view>
          <view v-for="(r,i) in status.receipts" :key="i">家长 {{i+1}}　{{receiptNames[r.action] || (r.read_at?'已读':'未读')}}</view>
          <button class="link" :disabled="busy" @click="confirm(true)">撤回反馈</button>
        </template>
      </template>
      <template v-else>
        <textarea class="feedback-body" v-model="body" auto-height :maxlength="3000" :disabled="busy" placeholder="填写考试表现与复习建议"/>
        <view v-if="file">{{file.name}} <text @click="file=null">移除</text></view>
        <button class="link" :disabled="busy" @click="choose">添加图片或 PDF（1 MB 内）</button>
        <button class="link" :disabled="busy || !body.trim()" @click="confirm(false)">预览并发布</button>
      </template>
    </view>
  </view>
</template>
<script setup>
import {ref,inject} from 'vue'
import {feedbackStatus,publishFeedback,withdrawFeedback,attachmentType,receiptNames} from '../api/parentPortal.js'
const {ctx,row}=defineProps({ctx:Object,row:Object})
const status=ref(),expanded=ref(false),busy=ref(false),file=ref(null),body=ref(''),notice=ref('')
function open(){expanded.value=!expanded.value;if(expanded.value)load()}
async function load(){
  busy.value=true;status.value=null
  try{status.value=await feedbackStatus(ctx,row.id);notice.value=''}
  catch{notice.value='暂不能核对，请检查任教权限及成绩是否已开放'}
  finally{busy.value=false}
}
const openPicker=inject('openPicker')
function choose(){
  function read(item){
    try{
      attachmentType(item.name)
      if(item.size>1048576)throw new Error('文件超过 1 MB')
      busy.value=true
      const finish=content=>{file.value={name:item.name,content};busy.value=false;notice.value=''}
      const fail=()=>{notice.value='附件读取失败';busy.value=false}
      // #ifdef H5
      const reader=new FileReader()
      reader.onload=()=>finish(reader.result.split(',')[1])
      reader.onerror=fail
      reader.readAsDataURL(item)
      // #endif
      // #ifdef MP-WEIXIN
      wx.getFileSystemManager().readFile({filePath:item.path,encoding:'base64',success:r=>finish(r.data),fail})
      // #endif
    }catch(e){busy.value=false;notice.value=e.message}
  }
  // #ifdef H5
  openPicker(complete=>uni.chooseFile({count:1,complete,success:r=>read(r.tempFiles[0])}))
  // #endif
  // #ifdef MP-WEIXIN
  openPicker(complete=>wx.chooseMessageFile({count:1,type:'all',complete,success:r=>read(r.tempFiles[0])}))
  // #endif
}
function confirm(remove){
  if(busy.value)return
  busy.value=true
  uni.showModal({title:remove?'撤回反馈':'向已绑定家长发布',
    content:[row.real_name || row.student,status.value.title,row.total_score+' 分',remove?'撤回后原附件将失效，本次反馈不能重新发布。':body.value,remove?'':file.value?.name].filter(Boolean).join('\n'),
    success:async r=>{
      if(!r.confirm){busy.value=false;return}
      try{
        if(remove)await withdrawFeedback(ctx,status.value.id)
        else await publishFeedback(ctx,row.id,body.value.trim(),file.value)
      }catch{notice.value='正在核对结果'}
      await load()
      if(status.value && !(remove?status.value.withdrawn:status.value.id))notice.value='未确认操作成功，请刷新核对'
      else if(status.value){file.value=null;body.value=''}
    },fail:()=>{busy.value=false}})
}
</script>
<style scoped>
.feedback-body{width:100%;min-height:130rpx;background:white;margin-top:16rpx}
</style>
