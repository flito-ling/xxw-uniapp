<template>
  <view v-if="profile" class="sheet">
    <view class="caption">登录账号</view>
    <view class="section">{{ ctx.account }}</view>
    <view class="tag">{{ ctx.profile.label }}</view>
  </view>
  <view class="section">{{ profile ? '关联班级' : '我的班级' }}</view>
  <PageState v-if="state" :state="state" :message="message" @retry="load" />
  <PageState v-else-if="!groups.length" state="empty" message="暂无关联班级" />
  <template v-else-if="profile">
    <view v-for="g in groups" :key="g.id" class="sheet">{{ g.class_name }}</view>
  </template>
  <template v-else>
    <picker :range="groups" range-key="class_name" @change="select(groups[$event.detail.value])">
      <view class="pick">{{ current.class_name }} ▾</view>
    </picker>
    <input class="search" v-model="keyword" placeholder="搜索学生姓名或账号" />
    <PageState v-if="roster.state.value" :state="roster.state.value" :message="roster.message.value" @retry="select(current)" />
    <PageState v-else-if="!filtered.length" state="empty" message="没有匹配的学生" />
    <template v-else>
      <view class="sheet" v-for="s in visible" :key="s.account">
        <view class="row"><text>{{ s.real_name || s.account }}</text><text class="tag">{{ labels[s.status] || s.status }}</text></view>
        <view class="row">
          <text class="caption">{{ s.account }}</text>
          <button v-if="ctx.can('user:read')" class="link" @click="open(s.account)">{{ selected === s.account ? '收起' : '查看资料' }}</button>
        </view>
        <view v-if="ctx.can('user:read') && selected === s.account" class="detail">{{ detail }}</view>
      </view>
      <Pager :total="filtered.length" :size="size" :page="page" @change="page = $event" />
    </template>
  </template>
</template>
<script setup>
import { ref, computed } from 'vue'
import { myClasses, students, studentDetail } from '../api/school.js'
import { useTask, usePagedDetails } from '../utils/work.js'
import PageState from './PageState.vue'
import Pager from './Pager.vue'
const { ctx } = defineProps({ ctx: Object })
const profile = ctx.key === 'profile'
const groups = ref([]), current = ref(null), rows = ref([]), keyword = ref('')
const labels = { ENROLLED: '在读', ABSENT: '休学', COMPLETED: '结课', NOT_IN_CLASS: '未入班' }
const { state, message, run } = useTask(), roster = useTask()
const size = 12
const filtered = computed(() => rows.value.filter(s => [s.account,s.real_name].join(' ').includes(keyword.value.trim())))
const { page, visible, selected, detail, expand } = usePagedDetails(filtered, [keyword,current], size)
function load() {
  run(() => myClasses(ctx), data => {
    groups.value = data
    if (!profile && data.length) select(data[0])
  })
}
function select(group) {
  current.value = group
  keyword.value = ''
  page.value = 1
  roster.run(() => students(ctx,group.id), data => { rows.value = data })
}
function open(account) {
  return expand(account, async () => {
    const data = await studentDetail(ctx,account)
    return '电话　' + (data.phone || '未填写') + '\n来源学校　' + (data.school || '未填写') +
      (data.grade ? '\n年级　' + data.grade : '')
  })
}
if (ctx.can('class:read')) load()
else state.value = 'forbidden'
</script>
