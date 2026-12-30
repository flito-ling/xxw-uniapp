<template>
  <view v-if="profile" class="sheet row">
    <view class="identity-name">{{ ctx.displayName }}</view>
    <text class="tag">{{ ctx.profile.label }}</text>
  </view>
  <view v-if="profile || !ctx.manager" class="section">{{ profile ? '关联班级' : '我的班级' }}</view>
  <PageState v-if="state" :state="state" :message="message" @retry="load" />
  <PageState v-else-if="!groups.length" state="empty" message="暂无关联班级" />
  <template v-else-if="profile">
    <view v-for="g in groups" :key="g.id" class="sheet">{{ g.class_name }}</view>
  </template>
  <template v-else>
    <picker :range="groups" range-key="class_name" @change="select(groups[$event.detail.value])">
      <view class="row class-picker">
        <text class="identity-name">{{ current?.class_name }}</text>
        <text class="choose-class">切换班级 ▾</text>
      </view>
    </picker>
    <input class="search" v-model="keyword" placeholder="搜索学生姓名或账号" />
    <AnalysisSummary v-if="ctx.can('analysis:classes') && ctx.can('analysis:read')" :ctx="ctx" :group="current.id"/>
    <PageState v-if="roster.state.value" :state="roster.state.value" :message="roster.message.value" @retry="select(current)" />
    <PageState v-else-if="!filtered.length" state="empty" :message="keyword.trim() ? '没有匹配的学生' : '该班暂无学生'" />
    <template v-else>
      <view class="section">学生名单 <text class="caption">{{ filtered.length }} 人</text></view>
      <view class="sheet" v-for="s in visible" :key="s.account">
        <view class="row"><text>{{ s.real_name || s.account }}</text><text class="tag">{{ labels[s.status] || s.status }}</text></view>
        <view class="row">
          <text class="caption">{{ s.account }}</text>
          <button v-if="ctx.can('user:read')" class="link" @click="open(s.account)">{{ selected === s.account ? '收起' : '查看资料' }}</button>
        </view>
        <view v-if="ctx.can('user:read') && selected === s.account" class="detail">{{ detail }}</view>
        <StudentActions v-if="ctx.can('user:read') && selected===s.account && detail && student?.account===s.account" :ctx="ctx" :student="student" :groups="groups"/>
      </view>
      <Pager :total="filtered.length" :size="size" :page="page" @change="page = $event" />
    </template>
  </template>
</template>
<script setup>
import { ref, computed } from 'vue'
import { getClassList, myClasses, students, studentDetail } from '../api/school.js'
import StudentActions from './StudentActions.vue'
import AnalysisSummary from './AnalysisSummary.vue'
import { useTask, usePagedDetails } from '../utils/work.js'
import PageState from './PageState.vue'
import Pager from './Pager.vue'
const { ctx } = defineProps({ ctx: Object })
const profile = ctx.key === 'profile'
const student=ref(null)
const groups = ref([]), current = ref(null), rows = ref([]), keyword = ref('')
const labels = { ENROLLED: '在读', ABSENT: '休学', COMPLETED: '结课', NOT_IN_CLASS: '未入班' }
const { state, message, run } = useTask(), roster = useTask()
const size = 12
const filtered = computed(() => rows.value.filter(s => [s.account,s.real_name].join(' ').includes(keyword.value.trim())))
const { page, visible, selected, detail, expand } = usePagedDetails(filtered, [keyword,current], size)
function load() {
  run(() => ctx.manager && !profile ? getClassList(ctx) : myClasses(ctx), data => {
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
let version=0
function open(account) {
  const seq=++version
  student.value=null
  return expand(account, async () => {
    const data = await studentDetail(ctx,account)
    if(seq===version)student.value={...data,account,real_name:rows.value.find(r=>r.account===account)?.real_name}
    return '电话　' + (data.phone || '未填写') + '\n来源学校　' + (data.school || '未填写') +
      (data.grade ? '\n年级　' + data.grade : '')
  })
}
if (ctx.can('class:read')) load()
else state.value = 'forbidden'
</script>
<style scoped>
.class-picker { background: white; padding: 24rpx 28rpx; border-radius: 24rpx; }
.identity-name { font-size: 34rpx; font-weight: 650; word-break: break-all; }
.choose-class { flex: none; font-size: 26rpx; color: #175ac5; }
</style>
