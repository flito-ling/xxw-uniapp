<template>
  <view class="screen">
    <view class="panel">
      <view class="brand">
        <image class="crest" src="/static/school.png" mode="aspectFit" />
        <text>新希望特长学校</text>
      </view>
      <view class="card">
        <view class="heading">账号登录</view>
        <view class="caption">请使用学校分配的账号登录</view>
        <label for="username" class="label">账号</label>
        <view class="field">
          <input id="username" v-model="username" :disabled="busy" :maxlength="-1"
            placeholder="请输入账号" confirm-type="next" @confirm="focusPassword = true" />
        </view>
        <label for="password" class="label">密码</label>
        <view class="field">
          <input id="password" v-model="password" :password="!visible" :focus="focusPassword"
            :disabled="busy" :maxlength="-1" placeholder="请输入密码" confirm-type="done"
            @blur="focusPassword = false" @confirm="submit" />
          <button class="toggle" @click="visible = !visible">{{ visible ? '隐藏' : '显示' }}</button>
        </view>
        <view v-if="message" class="notice" role="alert">{{ message }}</view>
        <button class="action" :disabled="busy" :loading="busy" @click="submit">
          {{ busy ? '正在登录' : '登录' }}
        </button>
        <!-- #ifdef MP-WEIXIN -->
        <navigator v-if="portalEnabled" class="family" url="/pages/family/home">家长入口 · 微信登录</navigator>
        <!-- #endif -->
      </view>
    </view>
  </view>
</template>
<script setup>
import { ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { signIn, validateLogin } from '../../api/user.js'
import { portalEnabled } from '../../api/parentPortal.js'
import { session } from '../../utils/session.js'

const username = ref('')
const password = ref('')
const busy = ref(false)
const visible = ref(false)
const focusPassword = ref(false)
const message = ref('')

onLoad(query => {
  if (query?.expired) message.value = '登录已失效，请重新登录'
  else if (query?.passwordState==='changed') message.value = '密码已修改，请使用新密码登录'
  else if (query?.passwordState==='unknown') message.value = '改密结果未确认，请先用新密码登录，如未生效再用原密码'
})
onShow(() => {
  if (session()) enter()
})

function enter() {
  uni.reLaunch({
    url: '/pages/index/index',
    fail() { message.value = '无法打开账号页，请重试' },
    complete() { busy.value = false }
  })
}

async function submit() {
  if (busy.value) return
  if (session()) return enter()
  message.value = validateLogin(username.value, password.value)
  if (message.value) return
  busy.value = true
  try {
    await signIn(username.value, password.value)
    enter()
  } catch (error) {
    message.value = error.message || '登录失败，请重试'
    busy.value = false
  } finally {
    password.value = ''
    visible.value = false
  }
}
</script>
<style scoped>
.family { text-align:center; color:#09645d; margin-top:20rpx; line-height:46px; background:#e5f6f1; border-radius:24rpx; font-size:30rpx; font-weight:600; }
.brand { display: flex; align-items: center; justify-content: center; margin-bottom: 60rpx;
  font-size: 39rpx; font-weight: 700; letter-spacing: 2rpx; }
.crest { width: 104rpx; height: 98rpx; margin-right: 20rpx; }
.caption { margin-top: 12rpx; }
.label { display: block; margin: 36rpx 0 14rpx; font-size: 29rpx; font-weight: 600; }
.field { display: flex; align-items: center; background: #f6f8fc; padding-left: 24rpx;
  border: 2rpx solid #dce5f2; border-radius: 20rpx; }
.field:focus-within { border-color: #175ac5; }
input { flex: 1; min-width: 0; height: 96rpx; min-height: 44px; font-size: 32rpx; }
.toggle { background: transparent; padding: 0 24rpx; font-size: 28rpx; line-height: 96rpx; color: #175ac5; }
.notice { margin-top: 24rpx; font-size: 28rpx; color: #ad3026; }
</style>
