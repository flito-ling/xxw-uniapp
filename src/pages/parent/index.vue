<template>
  <view class="parent docked">
    <view v-if="tab === 0">
      <view class="hero">
        <view class="row">
          <button class="switch" @click="choose">{{ child.name }} ﹀</button>
          <button class="profile" @click="go('profile')">学生档案 ›</button>
        </view>
        <view>{{ child.grade }} · 中心校区</view>
      </view>
      <view class="row">
        <view class="muted">演示数据 · 12月28日 周一</view>
        <button class="link" @click="go('inbox')"><Glyph name="bell" bare active />消息
          <text v-if="unread" class="tag hot">{{ unread }}</text>
        </button>
      </view>
      <view v-if="latest && unreadExams" class="box">
        <view class="row"><text class="title">最新反馈</text><text class="tag hot">未读</text>
          <button class="link" @click="openTab(1)">全部反馈 ›</button>
        </view>
        <view class="bold">{{ latest.title }}</view>
        <view class="muted">{{ teacher(latest.subject) }} · {{ latest.date }} · {{ latest.files.length }} 个附件</view>
        <view class="quote">{{ latest.comment }}</view>
        <button class="primary" @click="go('feedback', latest.id)">查看反馈与附件 ›</button>
      </view>
      <view class="box">
        <view class="row"><text class="title">下次课程</text><button class="link" @click="go('week')">周课表 ›</button></view>
        <ItemRow icon="calendar" :label="subjects[nextLesson.subject] + ' · ' + nextLesson.date"
          :note="nextLesson.time + '　' + teacher(nextLesson.subject) + ' · ' + nextLesson.room" @open="go('lesson', nextLesson.id)" />
      </view>
      <view v-if="latest && !unreadExams" class="box">
        <view class="row"><text class="title">最新反馈</text><button class="link" @click="openTab(1)">全部反馈 ›</button></view>
        <ItemRow icon="chat" :label="latest.title" :note="latest.date" :value="receipt(latest.id) || '待确认'" @open="go('feedback', latest.id)" />
      </view>
      <view class="box">
        <view class="row"><text class="title">剩余课时</text><button class="link" @click="go('hours', 0)">查看明细 ›</button></view>
        <view class="pair">
          <button v-for="(amount,i) in child.balances" :key="i" class="link amount" @click="go('hours', i)">
            {{ subjects[i] }} <text class="num">{{ amount }}</text> 节
          </button>
        </view>
      </view>
      <view class="box shortcuts">
        <button v-for="item in shortcuts" :key="item.name" @click="shortcut(item.name)">
          <Glyph :name="item.icon" />{{ item.label }}
        </button>
      </view>
      <view class="box">
        <ItemRow icon="study" label="阶段报告" :note="summaries.length ? '12 月数学、英语学习报告' : '暂无报告'" @open="openTab(2, 1)" />
        <ItemRow icon="school" label="元旦放假安排" note="12月28日 · 学校通知" @open="go('notice','holiday')" />
      </view>
      <view class="pair">
        <button class="primary light" @click="go('contact',0)">联系老师</button>
        <button class="primary light" @click="go('school')">联系学校</button>
      </view>
    </view>
    <view v-else>
      <view class="row">
        <button class="link" @click="choose">{{ child.name }} ﹀</button>
        <text class="muted">{{ tab === 1 ? unreadExams + ' 条未读' : child.grade }}</text>
      </view>
      <template v-if="tab === 1">
        <FilterBar :items="['全部','未读','数学','英语']" :active="filter" @select="filter = $event" />
        <view v-if="!visibleExams.length" class="box empty">
          <view>{{ filter === 1 ? '暂无未读反馈' : '暂无考试反馈，老师发布后会显示在这里。' }}</view>
          <button v-if="filter" class="primary light spaced" @click="filter = 0">查看全部</button>
          <button v-else class="primary light spaced" @click="go('contact',0)">联系老师</button>
        </view>
        <view v-for="exam in visibleExams" :key="exam.id" class="box">
          <button class="plain" @click="go('feedback',exam.id)">
            <view class="row">
              <text class="title">{{ exam.title }}</text>
              <text v-if="seen('feedback',exam.id)" class="tag">{{ receipt(exam.id) || '已读待确认' }}</text>
              <text v-else class="tag hot">未读</text>
            </view>
            <view class="muted">{{ teacher(exam.subject) }} · {{ exam.date }}</view>
            <view class="quote">{{ exam.comment }}</view>
            <view class="row muted">{{ exam.files.length }} 个附件 <text>查看详情 ›</text></view>
          </button>
        </view>
      </template>
      <template v-else-if="tab === 2">
        <FilterBar :items="['学习情况','阶段报告','学习资料']" :active="studyTab" @select="studyTab = $event" />
        <Materials v-if="studyTab === 2" :key="child.id" />
        <view v-else-if="!summaries.length" class="box empty">暂无已发布的学习数据</view>
        <template v-else-if="studyTab === 0">
          <FilterBar compact :items="subjects" :active="subject" @select="subject = $event" />
          <view class="box">
            <view class="row"><text class="title">{{ subjects[subject] }}成绩趋势</text><text class="tag">12 月 · {{ scores.length }} 次考试</text></view>
            <view class="row spaced"><text class="num">{{ scores[0].score }} / 100</text>
              <text v-if="scores.length > 1" class="tag green">比上次提高 {{ scores[0].score - scores[1].score }} 分</text>
              <text v-else class="muted">仅一次成绩，暂无趋势</text>
            </view>
            <view v-if="scores.length > 1" class="chart">
              <view v-for="exam in chronological" :key="exam.id" class="column">
                <text>{{ exam.score }}</text><view class="bar" :style="{ height: exam.score + 'px' }"></view>
                <text class="muted">{{ exam.date }}</text>
              </view>
            </view>
          </view>
          <Skills :report="summaries[subject]" />
          <view class="box"><view class="title">考试记录</view>
            <ItemRow v-for="exam in scores" :key="exam.id" icon="doc" :label="exam.title"
              :note="exam.date + ' · ' + exam.score + ' / 100　查看反馈'" @open="go('feedback',exam.id)" />
          </view>
          <button class="primary light" @click="go('report',summaries[subject].id)">查看本月{{ subjects[subject] }}报告</button>
        </template>
        <template v-else>
          <view v-for="r in summaries" :key="r.id" class="box">
            <view class="row"><text class="title">12 月{{ subjects[r.subject] }}学习报告</text><text class="tag">{{ teacher(r.subject) }}</text></view>
            <view class="muted">12月1日 — 12月28日</view><view class="quote">{{ r.comment }}</view>
            <button class="primary light" @click="go('report',r.id)">查看完整报告</button>
          </view>
        </template>
      </template>
      <template v-else>
        <view class="box">
          <ItemRow icon="user" label="学生档案" :note="child.name + ' · ' + child.grade" @open="go('profile')" />
          <ItemRow icon="swap" label="切换孩子" :note="'已绑定 ' + roster.length + ' 位学生'" @open="choose" />
          <ItemRow icon="bell" label="消息中心" :value="unread + ' 条未读'" @open="go('inbox')" />
        </view>
        <view class="box">
          <ItemRow icon="calendar" label="周课表" @open="go('week')" />
          <ItemRow icon="check" label="考勤记录" @open="go('attendance')" />
          <ItemRow icon="clock" label="课时明细" @open="go('hours',0)" />
          <ItemRow icon="folder" label="学习资料中心" @open="go('library')" />
          <ItemRow icon="chat" label="联系老师" @open="go('contact',0)" />
          <ItemRow icon="school" label="联系学校" @open="go('school')" />
        </view>
        <view class="box">
          <view class="title">预览体验</view>
          <view class="muted">仅使用本地样例。重置或重新启动会清空演示记录。</view>
          <ItemRow icon="chat" label="微信收到反馈" @open="go('wechat')" />
          <ItemRow icon="user" label="首次绑定" @open="go('invite')" />
          <ItemRow icon="reset" label="重置演示" @open="resetDemo" />
        </view>
      </template>
    </view>
    <view class="dock nav">
      <button v-for="(label,i) in tabs" :key="label" :class="{ active: tab === i }" @click="openTab(i)">
        <Glyph bare :active="tab === i" :name="icons[i]" />{{ label }}
        <view v-if="i === 1 && unreadExams" class="badge"></view>
      </button>
    </view>
  </view>
</template>
<script setup>
import { ref, computed } from 'vue'
import { family } from './family.js'
import { subjects, lessons } from './preview.js'
import { go } from './routes.js'
import FilterBar from './FilterBar.vue'
import ItemRow from './ItemRow.vue'
import Glyph from './Glyph.vue'
import Materials from './Materials.vue'
import Skills from './Skills.vue'

const { child, teacher, roster, exams, summaries, unread, unreadExams, seen, receipt } = family
const nextLesson = lessons.find(x => x.status === '待上课')
const latest = computed(() => exams.value[0])
const tabs = ['首页','反馈','学习','我的']
const icons = ['home','chat','study','user']
const shortcuts = [
  { name:'week', label:'周课表', icon:'calendar' }, { name:'attendance', label:'考勤', icon:'check' },
  { name:'study', label:'学情', icon:'chart' }, { name:'library', label:'资料中心', icon:'folder' }
]
const tab = ref(0)
const filter = ref(0)
const studyTab = ref(0)
const subject = ref(0)
const visibleExams = computed(() => exams.value.filter(e =>
  !filter.value || (filter.value === 1 ? !seen('feedback',e.id) : e.subject === filter.value - 2)))
const scores = computed(() => exams.value.filter(e => e.subject === subject.value))
const chronological = computed(() => [...scores.value].reverse())

function openTab(i, sub = 0) {
  tab.value = i
  filter.value = subject.value = 0
  studyTab.value = sub
  uni.setNavigationBarTitle({ title: (i ? tabs[i] : '新希望家校') + ' · 预览' })
  uni.pageScrollTo({ scrollTop: 0, duration: 0 })
}
function shortcut(name) {
  if (name === 'study') openTab(2)
  else go(name)
}
function choose() {
  uni.showActionSheet({
    itemList: roster.value.map(c => c.name + ' · ' + c.grade + (c.id === child.value.id ? '（当前）' : '')),
    success({ tapIndex }) {
      family.select(roster.value[tapIndex].id)
      openTab(tab.value)
    }
  })
}
function resetDemo() {
  family.reset()
  openTab(0)
}
</script>
<style>
@import './parent.css';
.hero { background: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22177%22%20height%3D%22117%22%20viewBox%3D%220%200%20177%20117%22%3E%3Ccircle%20cx%3D%22137%22%20cy%3D%2262%22%20r%3D%2240%22%20fill%3D%22%23ffdb83%22%2F%3E%3Cpath%20fill%3D%22%2381caff%22%20d%3D%22M0%20117Q81%2049%20177%2088V117%22%2F%3E%3Cpath%20fill%3D%22%23b1e8f9%22%20d%3D%22M51%20117Q110%2065%20177%2075V117%22%2F%3E%3Cpath%20fill%3D%22%235ca3ef%22%20d%3D%22M30%20117v-11l53-24%2063%2015%2031-6v26%22%2F%3E%3Cpath%20stroke%3D%22%23d9efff%22%20stroke-dasharray%3D%224%204%22%20fill%3D%22none%22%20d%3D%22M8%2078Q62%2096%2060%2063T42%2061Q40%2082%20107%2038%22%2F%3E%3Cpath%20fill%3D%22white%22%20d%3D%22m66%2026%2088-15-41%2055-9-25Z%22%2F%3E%3Cpath%20fill%3D%22%23a9d6ff%22%20d%3D%22m104%2041-7%2017%2020-17%2037-30Z%22%2F%3E%3Cpath%20fill%3D%22%236aa8ee%22%20d%3D%22m97%2058%2016-14-5%206-4-9Z%22%2F%3E%3Cpath%20d%3D%22M61%20110h84v7H61zm10-15h65v15H71z%22%20fill%3D%22%23fff%22%2F%3E%3Cpath%20d%3D%22M68%2095h71m-71%2014h71%22%20stroke%3D%22%23ffb44c%22%20stroke-width%3D%224%22%2F%3E%3Cpath%20fill%3D%22%23c4edff%22%20d%3D%22m78%2092%2012-17%2042%2011-4%206Z%22%2F%3E%3C%2Fsvg%3E") right bottom / 108px 70px no-repeat,linear-gradient(115deg,#174ecc,#408afb); padding:9px 16px 18px; color:white; font-size:13px; border-radius:19px; }
.hero button { color:white; margin:0; padding:0; background:transparent; line-height:44px; }
.hero .switch { font-size:21px; font-weight:bold; }
.hero .profile { font-size:13px; background:#2052bf; padding:0 8px; border-radius:18px; line-height:44px; }
.shortcuts,.nav { display:flex; justify-content:space-around; }
.shortcuts button,.nav button { display:flex; align-items:center; flex-direction:column; justify-content:center; gap:3px; font-size:13px; background:transparent; line-height:1.6; padding:0; margin:0; color:#526783; width:25%; }
.nav .active { color:#2459d5; font-weight:700; }
.badge { position:absolute; left:56%; top:0; background:#e34733; width:8px; height:8px; border-radius:50%; }
.parent .amount { color:#172d4b; }
.chart { display:flex; margin-top:15px; align-items:flex-end; justify-content:space-around; background:linear-gradient(transparent,#f4f8ff); }
.column { color:#2459d5; text-align:center; }
.bar { width:42px; border-radius:6px 6px 0 0; margin:auto; background:linear-gradient(#397dfa,#bad8ff); }
</style>
