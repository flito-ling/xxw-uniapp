<template>
  <view class="screen">
    <view class="panel">
      <view class="card">
        <PageState v-if="state" :state="state" :message="message" @retry="refresh" />
        <template v-else>
          <view class="caption">当前身份</view>
          <view class="heading">{{ active.label }}</view>
          <view class="account">{{ account }}</view>
          <FamilyReports v-if="familyReportsEnabled && active.code !== 'ROLE_STUDENT'" />
          <button v-if="active.code !== 'ROLE_VISITOR'" class="entry" @click="enterWork">进入{{ active.label }}工作台</button>
          <view class="caption">{{ menu.length > 1 ? '切换身份' : '我的身份' }}</view>
          <button v-for="role in menu" :key="role.code" class="role"
            :class="{ selected: role.code === active.code }" @click="selectRole(role)">
            <text>{{ role.label }}</text>
            <text v-if="role.code === active.code">当前使用</text>
          </button>
        </template>
      </view>
      <button class="action" @click="confirmLogout">退出登录</button>
    </view>
  </view>
</template>
<script setup>
import { ref } from 'vue'
import { onShow, onHide } from '@dcloudio/uni-app'
import { pagePermissions } from '../../api/user.js'
import { logout, session, pageRoles } from '../../utils/session.js'
import PageState from '../../components/PageState.vue'
import { openFeature } from '../../utils/work.js'
import FamilyReports from '../../components/FamilyReports.vue'
import { familyReportsEnabled } from '../../api/familyReports.js'

const state = ref('loading')
const account = ref('')
const message = ref('')
const menu = ref([])
const active = ref(null)
let sequence = 0
let pageOwner

onShow(refresh)
onHide(() => { sequence++; state.value = 'loading' })

async function refresh() {
  const id = ++sequence
  state.value = 'loading'
  const owner = session()
  if (pageOwner !== owner) active.value = null
  pageOwner = owner
  if (!owner) return logout()
  message.value = ''
  try {
    const permissions = await pagePermissions()
    if (id !== sequence) return
    if (session() !== owner) return refresh()
    menu.value = pageRoles(permissions)
    active.value = menu.value.find(role => role.code === active.value?.code) || menu.value[0]
    account.value = owner.account
    state.value = active.value ? '' : 'forbidden'
  } catch (error) {
    if (id !== sequence || error.code === 401) return
    if (session() !== owner) return refresh()
    state.value = error.code === 403 ? 'forbidden' : 'error'
    message.value = error.message
  }
}

function enterWork() {
  if (pageOwner !== session()) return refresh()
  openFeature(active.value.code, 'home')
}

function selectRole(role) {
  if (pageOwner !== session()) return refresh()
  active.value = role
}

function confirmLogout() {
  const owner = pageOwner
  if (owner !== session()) return refresh()
  uni.showModal({
    title: '退出登录', content: '确定退出当前账号吗？', confirmText: '退出',
    success({ confirm }) {
      // 弹窗打开期间，其他标签页可能已经换了账号。
      if (owner !== session()) return refresh()
      if (confirm) logout()
    }
  })
}
</script>
<style scoped>
.heading { margin-top: 8rpx; }
.account { margin: 16rpx 0 28rpx; font-size: 34rpx; word-break: break-all; }
.entry { color: #175ac5; background: #eaf1ff; margin-bottom: 32rpx; font-size: 30rpx; line-height: 46px; }
.role { display: flex; align-items: center; justify-content: space-between; margin-top: 18rpx; padding: 0 28rpx;
  font-size: 30rpx; line-height: 96rpx; color: #405b81; background: #f5f7fc; border-radius: 20rpx; }
.selected { background: #eaf1ff; color: #175ac5; font-weight: 600; }
</style>
