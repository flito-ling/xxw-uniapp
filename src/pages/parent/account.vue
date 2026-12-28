<template>
  <view class="parent">
    <template v-if="view === 'profile'">
      <view class="box">
        <view class="title">{{ child.name }}</view><view class="rule"></view>
        <view class="row">年级班级 <text>{{ child.grade }}</text></view>
        <view class="row">校区 <text>中心校区</text></view>
        <ItemRow v-for="(s,i) in subjects" :key="s" icon="user" :label="s+'老师'" :value="teacher(i)" @open="go('contact',i)" />
      </view>
      <button class="primary light" @click="go('school')">联系学校</button>
    </template>
    <template v-else-if="view === 'contact'">
      <view class="muted">{{ child.name }} · {{ child.grade }}</view>
      <FilterBar :items="teachers" :active="subject" @select="subject = $event" />
      <view class="box">
        <view class="title">{{ teacher(subject) }}</view>
        <view class="muted">工作微信　XXW_demo_{{ subject ? 'xu' : child.id === 'summer' ? 'chen' : 'zhou' }}</view>
        <view class="quote">已添加老师的家长可以返回微信，在原会话中继续沟通。</view>
        <button class="primary light" @click="hint('模拟复制，未修改剪贴板')">复制工作微信号（演示）</button>
        <button class="primary spaced" @click="chat">演示返回微信沟通</button>
      </view>
      <view class="box"><ItemRow icon="school" label="联系学校教务" note="课时、课程与绑定问题" @open="go('school')" /></view>
    </template>
    <view v-else-if="view === 'school'" class="box">
      <view class="title">新希望特长学校 · 中心校区</view><view class="muted">教务服务　周一至周日 09:00–18:00</view>
      <view class="quote">课时核对、学生绑定、课程安排等问题，请联系教务。</view>
      <ItemRow icon="phone" label="拨打教务电话（演示）" note="010-XXXX-6688" @open="hint('仅演示，未拨打电话')" />
    </view>
    <view v-else-if="view === 'invite'" class="box">
      <view class="title">新希望 · 中心校区</view>
      <template v-if="!verified">
        <view class="quote">模拟首次绑定，验证学校预留的监护人身份。</view>
        <button class="primary" @click="verified = true">微信登录并核验邀请（模拟）</button>
      </template>
      <template v-else>
        <view class="quote">林＊夏 · 六年级 · 启航一班</view>
        <view class="muted">请核对孩子信息。确认后将重置演示记录，仅保留这位孩子。</view>
        <button class="primary spaced" @click="bind">确认绑定</button>
      </template>
      <button class="primary light spaced" @click="go('school')">联系学校</button>
    </view>
    <view v-else-if="view === 'wechat'" class="box">
      <view class="tag">微信会话模拟 · 不发送消息</view>
      <view v-if="exams.length" class="quote">陈老师：您好，本次考试个人反馈已经发布。</view>
      <ItemRow v-if="exams.length" icon="chat" label="您有一份新的考试反馈" note="仅已绑定家长可查看" @open="go('feedback',exams[0].id)" />
      <view v-else class="quote">当前孩子还没有考试反馈。</view>
    </view>
    <Unavailable v-else />
  </view>
</template>
<script setup>
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { family } from './family.js'
import { subjects } from './preview.js'
import { go, validPage, hint, home } from './routes.js'
import FilterBar from './FilterBar.vue'
import ItemRow from './ItemRow.vue'
import Unavailable from './Unavailable.vue'
const { child, teacher, exams } = family
const view = ref('')
const subject = ref(0)
const verified = ref(false)
const teachers = computed(() => subjects.map((s,i) => teacher(i) + ' · ' + s))
onLoad(q => {
  if (!validPage(q,'account')) return
  if (q.view === 'contact') {
    if (!['0','1'].includes(q.id)) return
    subject.value = Number(q.id)
  }
  view.value = q.view
})
function chat() {
  uni.showModal({ title:teacher(subject.value) + ' · 模拟会话', content:'您好，有什么学习问题可以在这里和我沟通。', showCancel:false })
}
function bind() {
  family.reset(true)
  home()
}
</script>
<style>
@import './parent.css';
</style>
