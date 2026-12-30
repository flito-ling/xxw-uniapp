<template>
  <view class="account-page">
    <view class="panel">
      <PageState v-if="state" :state="state" :message="message" @retry="refresh" />
      <template v-else>
        <view class="identity">
          <view class="school"><image class="crest" src="/static/school.png" mode="aspectFit" />新希望特长学校</view>
          <view class="person">
            <text class="name">{{ name }}</text>
            <text class="heading">{{ active.label }}</text>
          </view>
          <button v-if="active.code !== 'ROLE_VISITOR'" class="enter" @click="enterWork">
            进入{{ active.label }}工作台<view class="arrow" />
          </button>
        </view>
        <view v-if="menu.length > 1" class="group">
          <view class="caption">切换身份</view>
          <button v-for="role in menu" :key="role.code" class="role line"
            :class="{ selected: role.code === active.code }" @click="selectRole(role)">
            <text>{{ role.label }}</text>
            <text v-if="role.code === active.code" class="current">当前使用</text>
            <view v-else class="arrow" />
          </button>
        </view>
        <FamilyReports v-if="familyReportsEnabled && ['ROLE_TEACHER','ROLE_VISITOR'].includes(active.code)" />
        <view class="group">
          <button class="line" @click="openPassword">
            <image class="icon" src="/static/work/lock.svg" />修改本人密码<view class="arrow" />
          </button>
        </view>
      </template>
      <button class="logout" @click="confirmLogout">退出登录</button>
    </view>
  </view>
</template>
<script setup>
import { ref } from 'vue'
import { onShow, onHide } from '@dcloudio/uni-app'
import { pageIdentity, displayName, switchRole } from '../../api/user.js'
import { logout, session, pageRoles } from '../../utils/session.js'
import PageState from '../../components/PageState.vue'
import { openFeature } from '../../utils/work.js'
import FamilyReports from '../../components/FamilyReports.vue'
import { familyReportsEnabled } from '../../api/familyReports.js'

const state = ref('loading')
const name = ref('')
const message = ref('')
const menu = ref([])
const active = ref(null)
let sequence = 0
let pageOwner
let serverRoles = false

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
    const { permissions, data } = await pageIdentity()
    if (id !== sequence) return
    if (session() !== owner) return refresh()
    serverRoles = Array.isArray(data?.roles) && data.roles.length > 0
    menu.value = pageRoles(serverRoles ? data.roles : permissions)
    active.value = menu.value.find(role => role.code === (owner.role || active.value?.code) && permissions.includes(role.code))
      || menu.value.find(role => permissions.includes(role.code))
    name.value = displayName(data)
    state.value = active.value ? '' : 'forbidden'
  } catch (error) {
    if (id !== sequence || error.code === 401) return
    if (session() !== owner) return refresh()
    state.value = error.code === 403 ? 'forbidden' : 'error'
    message.value = error.message
  }
}

function openPassword() {
  if (pageOwner !== session()) return refresh()
  uni.navigateTo({url:'/pages/password/password'})
}

function enterWork() {
  if (pageOwner !== session()) return refresh()
  openFeature(active.value.code, 'home')
}

async function selectRole(role) {
  if (pageOwner !== session()) return refresh()
  if (state.value || role.code === active.value.code) return
  if (!serverRoles) { active.value = role; return }
  state.value = 'loading'
  try {
    await switchRole(pageOwner, role.code)
    await refresh()
  } catch (error) {
    uni.showToast({ title: error.message, icon: 'none' })
    if (session()) await refresh()
  }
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
.account-page { padding: 36rpx 32rpx calc(56rpx + env(safe-area-inset-bottom)); }
.identity, .group { border-radius: 32rpx; background: white; box-shadow: 0 8rpx 32rpx rgba(37,59,98,.05); overflow: hidden; }
.identity { padding: 36rpx; background: linear-gradient(118deg,#143d81,#215ec2); color: white; }
.school, .person, .line, .enter { display: flex; align-items: center; }
.school { font-size: 27rpx; letter-spacing: 1rpx; color: #ecf4ff; }
.crest { height: 54rpx; width: 54rpx; border-radius: 50%; padding: 4rpx; background: white; margin-right: 16rpx; }
.person { margin: 38rpx 0 42rpx; gap: 18rpx; }
.name { font-size: 44rpx; font-weight: 650; word-break: break-all; }
.heading { flex: none; padding: 6rpx 18rpx; border-radius: 30rpx; font-size: 25rpx; font-weight: 500; background: #ffffff26; }
.enter { background: white; color: #164fa9; font-weight: 600; padding: 0 30rpx; justify-content: space-between; border-radius: 20rpx; font-size: 31rpx; line-height: 98rpx; }
.group { margin-top: 28rpx; }
.caption { padding: 28rpx 32rpx 6rpx; font-size: 26rpx; }
.line { text-align: left; padding: 0 34rpx; line-height: 110rpx; font-size: 30rpx; background: white; color: #162c48; border-radius: 0; }
.role + .role { border-top: 1px solid #eff3f8; }
.selected { color: #165ac3; font-weight: 600; }
.current { font-size: 26rpx; margin-left: auto; font-weight: 400; }
.arrow { margin-left: auto; width: 13rpx; height: 13rpx; border: solid #95a5bb; border-width: 0 4rpx 4rpx 0; transform: rotate(-45deg); }
.enter .arrow { border-color: currentColor; }
.icon { width: 42rpx; height: 42rpx; margin-right: 20rpx; }
.logout { color: #5c6d85; background: transparent; font-size: 30rpx; margin: 42rpx auto 0; line-height: 96rpx; }
</style>
