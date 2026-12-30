<template>
  <view class="work">
    <PageState v-if="state" :state="state" :message="message" @retry="refresh"/>
    <PageState v-else-if="!allowed" state="forbidden"/>
    <template v-else>
      <view class="sheet">
        <view class="caption">{{ typeText[exam.exam_type] }}</view>
        <view class="section">{{ exam.name }}</view>
        <view v-if="records.length>1">
          <view class="caption">请选择要查看的答卷</view>
          <button v-for="r in records" :key="r.id" class="link" :disabled="busy || historyId===r.id" @click="chooseHistory(r.id)">{{historyNames[r.answer_mode] || '答卷'}} · {{r.submit_time}}</button>
        </view>
        <view v-if="!historyId && records.length<2">
          <view v-if="exam.start_time">开始　{{ exam.start_time }}</view>
          <view v-if="feature === 'exams'">限时 {{ exam.duration }} 分钟，按统一结束时间收卷</view>
          <button v-if="mayStart && feature !== 'practice'" class="primary" :disabled="busy" @click="begin">{{ feature === 'exams' ? '开始考试' : '开始作业' }}</button>
          <view v-else class="caption">暂无可查看的答卷，请核对作答方式和公布状态。</view>
        </view>
        <view v-else-if="submitted" class="row">
          <text class="tag">已交卷</text>
          <text v-if="visible">{{ score == null ? '待批改' : '总分 ' + score }}</text>
          <text v-else>成绩暂未公布</text>
        </view>
        <view v-if="submitted && !visible && after" class="caption">预计开放　{{ after }}</view>
        <view v-if="notice" class="warning">{{ notice }}</view>
        <button v-if="submitted || !historyId || expired || uncertain" class="link" :disabled="busy" @click="refresh">重新核对状态</button>
      </view>
      <template v-if="current && (!submitted || allowedResults)">
        <view class="bar">
          <view class="row">
            <text v-if="photos.length">整卷照片 · {{photos.length}} 页</text>
            <text v-else>已答 {{ rows.length - missing.length }} / {{ rows.length }}</text>
            <text v-if="!submitted && timed" :class="{warning: seconds < 60}">{{ expired ? '已截止，请核对状态' : '剩余 ' + clock }}</text>
            <text v-if="!submitted && !expired">{{ saving ? '保存中' : dirty ? '未保存' : '已同步' }}</text>
          </view>
          <view v-if="failure" class="warning">
            {{ failure }}
            <button class="link" :disabled="busy || saving" @click="refresh">核对服务器答案</button>
          </view>
        </view>
        <view class="sheet">
          <ExamBlocks v-if="index === 0" :blocks="instructions"/>
          <template v-if="photos.length && index===0">
            <view v-for="(asset,i) in photos" :key="asset">
              <view class="caption">答卷第 {{i+1}} 页</view>
              <AnswerImage :asset="asset" :strokes="visible ? annotations[asset] : undefined"/>
            </view>
          </template>
          <view class="caption">{{ current.section }}　{{ index+1 }} / {{ rows.length }}</view>
          <view v-if="current.conflict" class="detail">
            此题有其他版本，当前显示本机草稿。服务器答案如下
            <view>{{ remoteText }}</view>
            <button class="link" @click="resolve(false)">采用服务器答案</button>
            <button v-if="!current.protected && !locked" class="link" @click="resolve(true)">保留本机答案并保存</button>
          </view>
          <view v-for="part in current.parts" :key="part.part_id">
            <view v-if="part.label" class="section">{{ part.label }}</view>
            <ExamBlocks :blocks="part.blocks"/>
            <AnswerField v-if="part.response" :key="current.question_id + ':' + part.part_id"
              :response="part.response" :answer="current.values[part.part_id]" :paper-photo="photos.length>0"
              :can-attach="canAttach && !locked" :pending="pending && pending.part===part.part_id ? pending : null"
              :uploading="uploading" @pick="pick(part.part_id)" @discard="pending=null" @attach="attach"
              :locked="locked || pictureBusy || !!current.conflict || current.meta[part.part_id]?.source === 'SCAN' || current.checked"
              :grade="visible ? current.grading[part.part_id] : null" :max="current.unit_scores?.[part.part_id]"
              :annotations="visible ? current.annotations.filter(a=>a.part_id===part.part_id) : []"
              :solution="visible && ctx.can('student:solutions') ? current.solutions?.[part.part_id] : null"
              @edit="edit(part.part_id,$event)"/>
          </view>
          <view class="row">
            <button class="link" :disabled="!index || pictureBusy" @click="jump(index-1)">上一题</button>
            <button v-if="!locked" class="link" :disabled="saving || !dirty" @click="saveAll">保存答案</button>
            <button class="link" :disabled="pictureBusy || index === rows.length-1" @click="jump(index+1)">下一题</button>
          </view>
        </view>
        <view class="sheet">
          <view class="caption">{{photos.length?'题号导航　第一题上方可查看整卷照片':'题号导航　浅色为未答完，橙色为待核对'}}</view>
          <view class="grid">
            <button v-for="(r,i) in rows" :key="r.question_id" class="num"
              :class="{done: !missing.includes(i), active:i===index, pending:r.conflict || r.dirty}" @click="jump(i)">{{ i+1 }}</button>
          </view>
          <button v-if="!submitted && !expired" class="primary" :disabled="locked || pictureBusy || !!failure" @click="confirmSubmit">
            {{ busy ? '处理中…' : feature === 'homework' ? '提交作业' : feature === 'practice' ? '提交练习' : '交卷' }}
          </button>
        </view>
      </template>
    </template>
  </view>
</template>
<script setup>
import { computed, ref, shallowRef, provide } from 'vue'
import { onLoad, onShow, onHide, onUnload, onBackPress } from '@dcloudio/uni-app'
import { releaseImage } from '../../utils/answerImages.js'
import { choosePicture, uploadAnswer, attachPicture } from '../../api/photo.js'
import { session } from '../../utils/session.js'
import { workspace, list, writeError } from '../../utils/work.js'
import { exams, examTypes, typeText } from '../../api/study.js'
import { answers, canStart, canResume, clearDraft, complete, deadline, describeAnswers, histories, imageSource, paper, questions,
  recover, remember, save, selectHistory, start, submit, writer } from '../../api/attempt.js'
import PageState from '../../components/PageState.vue'
import ExamBlocks from '../../components/ExamBlocks.vue'
import AnswerField from '../../components/AnswerField.vue'
import AnswerImage from '../../components/AnswerImage.vue'

const ctx = shallowRef(null), exam = ref(null), feature = ref(''), historyId = ref('')
const state = ref('loading'), message = ref(''), busy = ref(false), uncertain = ref(false)
const rows = ref([]), instructions = ref([]), index = ref(0), notice = ref('')
const current = computed(() => rows.value[index.value])
const submitted = ref(false), published = ref(false), score = ref(null), after = ref('')
const allowed = computed(() => ctx.value?.accessible && ctx.value.can('exam:answers') && ctx.value.can('exam:history'))
const allowedResults = computed(() => allowed.value && ctx.value.can('student:results'))
const visible = computed(() => submitted.value && published.value && allowedResults.value)
const photos = ref([]), resultsOnly = ref(false)
const records = ref([]), historyNames = {PHOTO:'整卷照片',CARD:'答题卡',ONLINE:'线上答卷'}
function chooseHistory(id){
  if(busy.value || !records.value.some(r=>r.id===id))return
  historyId.value=id
  index.value=0
  releaseImages()
  refresh()
}
const annotations = ref({})
const mayStart = computed(() => !resultsOnly.value && allowed.value && ctx.value.can('exam:take') &&
  (canStart(exam.value) || canResume(ctx.value,exam.value)))
const end = ref(Infinity), now = ref(Date.now())
const timed = computed(() => Number.isFinite(end.value))
const seconds = computed(() => Math.max(0,Math.ceil((end.value-now.value)/1000)))
const expired = computed(() => timed.value && !seconds.value)
const clock = computed(() => Math.floor(seconds.value/60) + ':' + String(seconds.value%60).padStart(2,'0'))
const saving = ref(0)
const dirty = computed(() => rows.value.some(r => r.dirty))
const failure = computed(() => rows.value.find(r => r.error)?.error || '')
const locked = computed(() => busy.value || uncertain.value || submitted.value || expired.value || !mayStart.value)
const pending=ref(null), picking=ref(false), uploading=ref(false)
const pictureBusy=computed(()=>!!pending.value || picking.value || uploading.value)
const canAttach=computed(()=>ctx.value?.can('question:asset') && ctx.value.can('question:read') && !failure.value)
const missing = computed(() => rows.value.flatMap((r,i) => r.parts.some(p =>
  p.response && !complete(p.response,r.values[p.part_id])) ? [i] : []))
const remoteText = computed(() => current.value?.conflict ? describeAnswers(current.value) : '')
let preferred, owner, examId, interval, timer, disposed = false, hidden = false
const images = new Map()
function releaseImages(){
  for(const promise of images.values())promise.then(releaseImage,()=>{})
  images.clear()
}
provide('examImage',(asset,scope) => {
  const key = historyId.value + ':' + scope + ':' + asset
  if (!images.has(key)) images.set(key,imageSource(ctx.value,historyId.value,asset,scope)
    .catch(e => { images.delete(key); throw e }))
  return images.get(key)
})
onLoad(query => {
  owner = session()
  examId = String(query.exam)
  feature.value = query.feature
  resultsOnly.value = query.results === '1'
  if(resultsOnly.value)preferred=query.history
  interval = setInterval(() => { now.value = Date.now() },500)
})
onShow(() => { hidden = false; refresh() })
onHide(() => { hidden = true; clearTimeout(timer) })
onUnload(() => { disposed = true; clearInterval(interval); clearTimeout(timer); releaseImages() })
onBackPress(() => {
  if (state.value || !allowed.value || expired.value || (!busy.value && !dirty.value && !pictureBusy.value)) return false
  uni.showToast({title:'请先完成保存或核对答案',icon:'none'})
  return true
})
function checkOwner() {
  if (disposed || !owner || session() !== owner) throw new Error('身份已变化，请返回工作台')
}
function jump(i) {
  if(pictureBusy.value)return
  index.value = i
  uni.pageScrollTo({scrollTop:0,duration:0})
}
async function refresh() {
  if (busy.value || disposed) return
  busy.value = true
  state.value = 'loading'
  clearTimeout(timer)
  try {
    checkOwner()
    if (!['exams','homework','practice'].includes(feature.value)) throw new Error('入口无效')
    await Promise.allSettled([...inFlight])
    releaseImages()
    ctx.value = await workspace(owner,'ROLE_STUDENT',feature.value)
    if(!allowed.value || (resultsOnly.value && !allowedResults.value))throw Object.assign(new Error('当前账号无查看权限'),{code:403})
    const matches = await exams(ctx.value)
    exam.value = matches.find(e => String(e.id) === examId && examTypes[feature.value].includes(e.exam_type))
    if (!exam.value) throw new Error('当前场次不可用')
    const all = await histories(ctx.value,exam.value)
    records.value = resultsOnly.value ? all.filter(r=>r.submit_time) : []
    if(preferred){
      historyId.value=records.value.find(r=>String(r.id)===preferred)?.id || ''
      preferred=null
    }
    if(resultsOnly.value && historyId.value && !records.value.some(r=>String(r.id)===String(historyId.value))){
      historyId.value=''
      rows.value=[]
      submitted.value=false
      index.value=0
    }
    const record = !historyId.value && records.value.length>1 ? null : selectHistory(all,historyId.value,resultsOnly.value)
    if (record && !historyId.value) historyId.value = record.id
    if (historyId.value) await readAttempt(record)
    if(resultsOnly.value && !allowedResults.value)throw Object.assign(new Error('当前账号无查看权限'),{code:403})
    if(pending.value && (!samePart(pending.value) || !canAttach.value || submitted.value || !mayStart.value)){
      pending.value=null
      notice.value='答卷状态变化，待上传照片已取消'
    }
    checkOwner()
    state.value = ''
    uncertain.value = false
  } catch(e) {
    state.value = e.code === 403 ? 'forbidden' : 'error'
    message.value = e.message
  } finally { busy.value = false }
}
async function readAttempt(record) {
  const id = historyId.value
  const sent = Date.now()
  const result = await answers(ctx.value,id)
  if (typeof result?.submitted !== 'boolean') throw new Error('答卷状态异常')
  submitted.value = result.submitted
  if (resultsOnly.value && !submitted.value) throw new Error('答卷尚未提交')
  published.value = result.results_visible === true
  after.value = result.visible_after || ''
  end.value = deadline(exam.value,result,sent)
  now.value = Date.now()
  score.value = record && String(record.id) === String(id) && Number(record.is_marked) === 1 ? record.total_score : null
  if (submitted.value) {
    clearDraft(owner,String(id))
    notice.value = ''
  }
  else if (!mayStart.value) notice.value = '当前场次已停止线上作答'
  else if (uncertain.value) notice.value = '尚未确认交卷，请核对状态后再操作'
  if (submitted.value && !allowedResults.value) { rows.value = []; return }
  const doc = await paper(ctx.value,id)
  photos.value = result.paper_images || []
  annotations.value = visible.value ? result.paper_annotations || {} : {}
  const items = new Map(list(result.items).map(r => [String(r.question_id),r]))
  instructions.value = doc.instructions || []
  rows.value = questions(doc).map(item => {
    const key = String(item.question_id), remote = items.get(key)
    const old = recover(owner,String(id),item), values = remote?.answers || {}
    const version = remote?.row_version ?? 0, meta = remote?.answer_meta || {}
    const keep = !submitted.value && old?.dirty && JSON.stringify(old.values) !== JSON.stringify(values)
    const conflict = keep && (old.version !== version || old.conflict || remote?.review_checked)
    const row = { ...item, meta, version, checked:!!remote?.review_checked, grading:visible.value ? remote?.grading || {} : {},
      annotations:visible.value ? remote?.image_annotations || [] : [],
      protected:!!remote?.review_checked || Object.values(meta).some(m => m.source === 'SCAN') ||
        Object.values(values).some(v => v?.asset_ids?.length),
      values:keep ? old.values : values, dirty:!!keep, conflict:conflict ? values : null,
      error:conflict ? '答案版本变化，请检查橙色题号' : '' }
    if (old) remember(owner,String(id),row)
    return row
  })
  if (dirty.value && !failure.value) notice.value = '本机仍有未同步的答案，请检查后保存'
}
async function begin() {
  if (locked.value || historyId.value) return
  busy.value = true
  try {
    checkOwner()
    historyId.value = await start(ctx.value,exam.value)
  } catch(e) { notice.value = writeError(e) }
  finally { busy.value = false }
  await refresh()
}
const inFlight = new Set()
const flush = writer(async (row, data) => {
  checkOwner()
  if (!mayStart.value || Date.now() >= end.value || submitted.value || row.conflict || row.error) throw new Error('请核对答卷状态')
  return save(ctx.value,historyId.value,row,row.version,data)
})
function edit(part,value) {
  const row = current.value
  if (locked.value || row.conflict || row.checked || row.meta[part]?.source === 'SCAN') return
  row.values = { ...row.values, [part]:value }
  row.dirty = true
  remember(owner,String(historyId.value),row)
  clearTimeout(timer)
  timer = setTimeout(saveAll,seconds.value <= 30 ? 0 : 550)
}
function resolve(local) {
  const row = current.value
  if (!local) row.values = row.conflict
  row.dirty = local
  row.conflict = null
  row.error = ''
  remember(owner,String(historyId.value),row)
  if (local) saveAll()
}
async function saveAll() {
  clearTimeout(timer)
  if (disposed || hidden || uncertain.value || !mayStart.value) return false
  const tasks = rows.value.filter(r => r.dirty && !r.error).map(async row => {
    const task = flush(row)
    inFlight.add(task)
    saving.value++
    try { await task }
    catch(e) { row.error = e.code === 409 ? '答案版本冲突，请先核对' : '保存未确认，请先核对' }
    finally {
      if (!disposed) remember(owner,String(historyId.value),row)
      saving.value--
      inFlight.delete(task)
    }
  })
  await Promise.all(tasks)
  if (!dirty.value) notice.value = ''
  return !dirty.value && !failure.value
}
function samePart(photo){
  const row=current.value
  return row && photo.history===historyId.value && photo.question===row.question_id &&
    photo.revision===row.question_revision_id && row.parts.some(p=>p.part_id===photo.part && p.response?.kind==='text') &&
    !row.checked && !row.conflict && row.meta[photo.part]?.source!=='SCAN'
}
async function pick(part){
  if(locked.value || pictureBusy.value || !canAttach.value)return
  const target={part,history:historyId.value,question:current.value.question_id,revision:current.value.question_revision_id}
  if(!samePart(target))return
  picking.value=true
  try{
    if(!await saveAll() || locked.value || hidden || !samePart(target))return
    checkOwner()
    const file=await choosePicture()
    checkOwner()
    if(file && samePart(target) && !submitted.value) pending.value={...target,...file}
  }catch(e){ notice.value=e.message }
  finally{ picking.value=false }
}
async function attach(){
  const file=pending.value
  if(!file || uploading.value || locked.value)return
  uploading.value=true
  function check(){
    checkOwner()
    if(hidden || locked.value || Date.now()>=end.value || !canAttach.value || pending.value!==file || !samePart(file))
      throw new Error('答卷状态变化，请重新核对')
  }
  try{
    if(!await ctx.value.revalidate())throw new Error('权限变化，请重新进入')
    check()
    const asset=await uploadAnswer(ctx.value,file.history,file)
    check()
    edit(file.part,attachPicture(current.value.values[file.part],asset))
    pending.value=null
    await saveAll()
  }catch(e){file.error=e.message}
  finally{uploading.value=false}
}
function confirmSubmit() {
  if (locked.value || pictureBusy.value || failure.value) return
  busy.value = true
  uni.showModal({
    title: feature.value === 'homework' ? '确认提交作业' : feature.value === 'practice' ? '确认提交练习' : '确认交卷',
    content: (missing.value.length ? '还有 ' + missing.value.length + ' 题未答完。' : '') + '提交后无法修改，确定提交吗？',
    success: async ({confirm}) => {
      if (!confirm) { busy.value = false; return }
      try {
        if (!await saveAll()) return
        checkOwner()
        if (Date.now() >= end.value) throw new Error('已截止，请核对收卷状态')
        uncertain.value = true
        await submit(ctx.value,historyId.value)
      } catch(e) { notice.value = writeError(e) }
      finally { busy.value = false }
      await refresh()
    },
    fail: () => { busy.value = false }
  })
}
</script>
<style scoped>
.bar { position:sticky; top:var(--window-top,0); z-index:2; padding:20rpx; background:#163966; color:white; border-radius:20rpx; margin-bottom:16rpx; font-size:26rpx; }
.bar .warning,.bar .link { color:#ffdb9e; }
.grid { display:flex; flex-wrap:wrap; gap:14rpx; margin:20rpx 0; }
.num { margin:0; padding:0; width:78rpx; line-height:78rpx; font-size:28rpx; color:#526583; background:#f1f5fb; border:2px solid transparent; }
.done { background:#d9f4ec; color:#07624e; }
.pending { background:#ffebc7; color:#89430a; }
.active { border-color:#175ac5; }
.primary { background:#175ac5; color:white; margin-top:26rpx; font-size:32rpx; }
</style>
