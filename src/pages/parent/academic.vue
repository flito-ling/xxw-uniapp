<template>
  <view class="parent" :class="{ docked:view === 'hours' || view === 'lesson' }">
    <view class="row">
      <text class="title">{{ child.name }}</text>
      <button v-if="view === 'week'" class="link" @click="go('attendance')">考勤记录 ›</button>
      <button v-else-if="view === 'attendance'" class="link" @click="go('week')">查看课表 ›</button>
      <text v-else class="muted">{{ view === 'hours' ? '截至 12月28日' : '中心校区' }}</text>
    </view>
    <template v-if="view === 'week'">
      <FilterBar :items="['上周','本周','下周']" :active="week" @select="week = $event" />
      <view class="box">
        <view class="title">{{ ranges[week] }}</view>
        <ItemRow v-for="c in weekly" :key="c.id" icon="calendar" :label="subjects[c.subject] + ' · ' + c.date"
          :note="c.time+'　'+teacher(c.subject)+' · '+c.room" :value="c.status" @open="go('lesson',c.id)" />
      </view>
      <view v-if="week === 1" class="box">
        <ItemRow icon="school" label="元旦放假安排" note="教务处 · 学校通知" @open="go('notice','holiday')" />
      </view>
    </template>
    <template v-else-if="view === 'attendance'">
      <view class="box spaced">
        <view class="title">{{ ranges[0] }}</view>
        <view class="quote">出勤 3 次（含补课 1 次） · 请假 1 次 · 缺勤 1 次</view>
        <view class="muted">已取消课程不计入考勤。</view>
      </view>
      <FilterBar :items="statuses" :active="filter" @select="filter = $event" />
      <view class="box">
        <ItemRow v-for="c in attendance" :key="c.id" icon="check" :label="subjects[c.subject]+' · '+c.status"
          :note="c.date + '　' + c.charge" @open="go('lesson',c.id)" />
      </view>
    </template>
    <template v-else-if="view === 'lesson' && lesson">
      <view class="box spaced">
        <view class="row"><text class="title">{{ subjects[lesson.subject] }} · {{ child.grade }}</text><text class="tag">{{ lesson.status }}</text></view>
        <view class="rule"></view>
        <view class="row">日期 <text>{{ lesson.date }}</text></view>
        <view class="row">时间 <text>{{ lesson.time }}</text></view>
        <view class="row">任课教师 <text>{{ teacher(lesson.subject) }}</text></view>
        <view class="row">上课地点 <text>{{ lesson.room }}</text></view>
        <view class="rule"></view>
        <view class="row">课时变动 <text>{{ lesson.charge }}</text></view>
        <view v-if="lesson.id === '22'" class="quote">已安排 12月24日 补课。
          <button class="link" @click="go('lesson','24')">查看补课 ›</button>
        </view>
        <view v-if="lesson.id === '24'" class="quote">补 12月22日 的英语课，已签到。</view>
        <view v-if="lesson.id === '23'" class="quote">本次缺勤样例已扣课。如有疑问，请联系教务核对。</view>
      </view>
      <view class="box">
        <ItemRow icon="clock" :label="'查看'+subjects[lesson.subject]+'课时明细'" @open="go('hours',lesson.subject)" />
        <ItemRow icon="chat" :label="'联系'+teacher(lesson.subject)" @open="go('contact',lesson.subject)" />
      </view>
      <view class="dock"><button class="primary" @click="go('school')">联系教务</button></view>
    </template>
    <template v-else-if="view === 'hours'">
      <FilterBar :items="subjects" :active="subject" @select="selectSubject" />
      <view class="box">
        <view class="row"><text class="title">{{ subjects[subject] }}课程包</text><text class="tag">有效至 2027年6月30日</text></view>
        <view class="spaced"><text class="num">{{ pack.remaining }}</text> 节可用</view>
        <view class="track"><view class="fill" :style="{ width:usedPercent+'%' }"></view></view>
        <view class="row muted"><text>已用 {{ pack.used }} 节（{{ usedPercent }}%）</text><text>总计 {{ pack.total }} 节</text></view>
        <view class="muted">含赠送 2 节 · 购入 {{ pack.total - 2 }} 节</view>
        <view v-if="pack.low" class="quote">课时余量较少，建议提前咨询教务。</view>
      </view>
      <view class="box">
        <view class="title">近一周流水</view>
        <view class="muted">{{ ranges[0] }} · 期初 {{ pack.opening }} 节</view>
        <ItemRow v-for="r in pack.rows" :key="r.id" :label="r.reason" :note="r.date"
          :value="(r.delta > 0 ? '+' : '') + r.delta + ' 节 · 余额 ' + r.balance" @open="go('lesson',r.lesson)" />
      </view>
      <view class="dock"><button class="primary light" @click="go('school')">核对课时或咨询续费</button></view>
    </template>
    <Unavailable v-else />
  </view>
</template>
<script setup>
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { family } from './family.js'
import { lessons, subjects, samplePackage } from './preview.js'
import { go, validPage } from './routes.js'
import FilterBar from './FilterBar.vue'
import ItemRow from './ItemRow.vue'
import Unavailable from './Unavailable.vue'
const { child, teacher } = family
const view = ref('')
const week = ref(1)
const ranges = ['12月21日 – 27日','12月28日 – 1月3日','1月4日 – 10日']
const weekly = computed(() => lessons.filter(c => c.week === week.value))
const lesson = ref(null)
const filter = ref(0)
const statuses = ['全部','出勤','请假','缺勤']
const attendance = computed(() => lessons.filter(c => c.week === 0 && c.status !== '取消' &&
  (!filter.value || c.status === statuses[filter.value] || (filter.value === 1 && c.status === '补课'))).reverse())
const subject = ref(0)
const pack = computed(() => samplePackage(child.value,subject.value))
const usedPercent = computed(() => Math.round(pack.value.used / pack.value.total * 100))
function selectSubject(i) {
  subject.value = i
  family.mark('hours',String(i))
}
onLoad(q => {
  if (!validPage(q,'academic')) return
  if (q.view === 'lesson') {
    lesson.value = lessons.find(c => c.id === q.id)
    if (!lesson.value) return
    family.mark('lesson',q.id)
  }
  if (q.view === 'hours') {
    if (!['0','1'].includes(q.id)) return
    selectSubject(Number(q.id))
  }
  view.value = q.view
})
</script>
<style>
@import './parent.css';
</style>
