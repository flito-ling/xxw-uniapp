<template>
  <view class="work">
    <view class="sheet" :key="formId">
      <view class="section">修改本人密码</view>
      <view class="caption">修改成功后，所有设备都需要重新登录。</view>
      <view class="label">原密码</view>
      <input v-model="old" @blur="old=$event.detail.value" password class="entry" :disabled="busy" :maxlength="-1" placeholder="请输入原密码" confirm-type="next"/>
      <view class="label">新密码</view>
      <input v-model="next" @blur="next=$event.detail.value" password class="entry" :disabled="busy" :maxlength="-1" placeholder="请输入不同于原密码的新密码" confirm-type="next"/>
      <view class="label">确认新密码</view>
      <input v-model="confirmation" @blur="confirmation=$event.detail.value" password class="entry" :disabled="busy" :maxlength="-1" placeholder="请再次输入新密码" confirm-type="done" @confirm="confirmPassword"/>
      <view v-if="error" class="error" role="alert">{{error}}</view>
      <button class="save" :disabled="busy" :loading="busy" @click="submit">确认修改</button>
    </view>
  </view>
</template>
<script setup>
import {ref} from 'vue'
import {onLoad,onShow,onHide,onUnload,onBackPress} from '@dcloudio/uni-app'
import {session,logout} from '../../utils/session.js'
import {validateChange,changePassword} from '../../api/user.js'

const old=ref(''),next=ref(''),confirmation=ref(''),error=ref(''),busy=ref(false)
const formId=ref(0)
let owner
function clear(){
  old.value=next.value=confirmation.value=''
  formId.value++
}
onLoad(()=>{owner=session()})
onShow(()=>{
  if(!session())logout()
  else if(owner!==session())uni.reLaunch({url:'/pages/index/index'})
})
onHide(clear)
onUnload(clear)
onBackPress(()=>busy.value)
function confirmPassword(event){
  confirmation.value=event.detail.value
  submit()
}
async function submit(){
  if(busy.value)return
  error.value=validateChange(old.value,next.value,confirmation.value)
  if(error.value)return
  busy.value=true
  try{
    await changePassword(owner,old.value,next.value,confirmation.value)
    if(owner===session())logout(false,'changed')
  }catch(e){
    if(owner!==session())return
    if(e.code===400)error.value='原密码不正确或新密码不符合要求，请重新输入'
    else if(e.code===403)error.value='当前身份不能修改密码'
    else if(e.code===409)logout(true)
    else if(e.kind)logout(false,'unknown')
    else error.value=e.message
  }finally{clear();busy.value=false}
}
</script>
<style scoped>
.label{margin:32rpx 0 12rpx;font-size:28rpx;color:#344864}
.entry{height:88rpx;padding:0 20rpx;background:#f3f6fa;border:1px solid #d8e2f0;border-radius:16rpx}
.save{background:#175ac5;color:white;margin-top:40rpx;font-size:32rpx}
.error{margin-top:24rpx;color:#a63c17}
</style>
