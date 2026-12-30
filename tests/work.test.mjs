import test from 'node:test'
import assert from 'node:assert/strict'
import { dateText, parseDate, occursOnDate, week } from '../src/utils/calendar.js'
import { countPendingExams, countPendingMistakes } from '../src/utils/homeStatus.js'
import { timetableRows, studentDetail } from '../src/api/school.js'
import { book } from '../src/api/study.js'
import { buildAttendanceCheckPayload, draft, submit } from '../src/api/attendance.js'
import { session, saveSession } from '../src/utils/session.js'
import { workspace, usePagedDetails } from '../src/utils/work.js'
import { ref, nextTick } from 'vue'

test('Web schedule.js 日期、周日、跨年与停排', () => {
  const row = { day_of_week: 7, start_date: '2024-12-29', end_date: '2025-01-05' }
  assert.ok(occursOnDate(row,row.start_date))
  assert.ok(occursOnDate(row,row.end_date))
  assert.ok(!occursOnDate(row,'2025-01-12'))
  assert.ok(!occursOnDate({ ...row,status: 'CANCELLED' },row.end_date))
  assert.equal(week(row.end_date)[0],'2024-12-30')
  assert.equal(parseDate('2025-02-29'),null)
  assert.equal(dateText(parseDate('2024-02-29')),'2024-02-29')
})

test('Web homeEntryStatus.js 待参加和错题口径', () => {
  const rows = ['ONGOING','PUBLISHED','FINISHED','DRAFT'].map((status,id) => ({ status,id,exam_type: 'FORMAL_EXAM' }))
  assert.equal(countPendingExams(rows,['1'],'FORMAL_EXAM'),1)
  assert.equal(countPendingExams(rows,[],'CLASSROOM_PRACTICE'),0)
  assert.equal(countPendingMistakes([{ status: 'reviewed' },{}]),1)
})

test('Web timetable.matrix 校区、教室与按账号去重', () => {
  const member = { account: 'demo',class_id: '1' }
  const [row] = timetableRows({ schools: [{ id: '2',name: '东' }], members: [member,member],
    lessons: [{ class_id: '1',school_id: '2',room_name: '教室' }] })
  assert.equal(row.size,1)
  assert.equal(row.school_name,'东')
  assert.equal(row.classroom_name,'教室')
})

test('班级查询绝不以其他学生代替指定账号', async () => {
  await assert.rejects(studentDetail({ call: async () => [{ account: 'other' }] },'demo'),/未找到/)
})

test('题目摘要每组最多 100 条，保留顺序与收藏状态', async () => {
  const batches = []
  const data = await book({ key: 'favorites', account: 'demo',can: () => true,
    call: async (op,path,ids) => {
      if (op === 'collection:read') return Array.from({ length: 201 },(_,i) => ({ question_id: String(i) }))
      batches.push(ids.length)
      return ids.reverse().map(id => ({ id,title: id }))
    } })
  assert.deepEqual(batches,[100,100,1])
  assert.ok(data.every(r => r.saved && r.title === r.question_id))
})

test('Web 考勤参数、休学锁定、非今日禁止提交', async () => {
  const day = dateText(new Date())
  const query = buildAttendanceCheckPayload({ class_id: '1',course_id: '2',id: '3' },day)
  assert.deepEqual(query,{ class_id: 1, course_id: 2,class_course_id: 3,attendance_date: day })
  const rows = await draft({ call: async op => op === 'class:read'
    ? { students: [{ account: 'demo' },{account:'active'},{account:'done'}],status: ['ABSENT','ENROLLED','COMPLETED'] } : null },query)
  assert.deepEqual(rows.map(r => r.student),['demo','active'])
  assert.equal(rows[0].status,'SUSPENDED')
  assert.throws(() => submit({}, { ...query,attendance_date: '2001-01-01' },null,rows),/日期/)
})

test('角色、操作限制、账号切换均在业务请求前拦截', async () => {
  process.env.VITE_API_BASE_URL = '/api'
  let stored, calls = 0
  globalThis.uni = {
    setStorageSync(k,v) { stored = v },
    getStorageSync() { return stored },
    request({success}) {
      calls++
      success({ statusCode: 200, header: { 'X-Denied-Operations': 'collection:create,exam:read' },
        data: '{"code":200,"permissions":["ROLE_STUDENT"]}' })
    }
  }
  saveSession('demo','fixture')
  const ctx = await workspace(session(),'ROLE_STUDENT','home')
  assert.ok(!ctx.entries.some(e => e.id === 'exams'))
  await assert.rejects(workspace(session(),'ROLE_STUDENT','exams'),{ code: 403 })
  await assert.rejects(workspace(session(),'ROLE_TEACHER','attendance'),{ code: 403 })
  await assert.rejects(ctx.call('collection:create','/fixture',{}),{ code: 403 })
  saveSession('other','another')
  await assert.rejects(ctx.call('class:read','/fixture'),/切换/)
  assert.equal(calls,3)
})

test('选图返回只恢复相同账号和权限的页面，撤销学生资料权限后重新加载',async()=>{
  process.env.VITE_API_BASE_URL='/api'
  let stored,denied='',account='teacher'
  globalThis.uni={
    setStorageSync(k,v){stored=v},
    getStorageSync(){return stored},
    request({success}){
      success({statusCode:200,header:{'X-Denied-Operations':denied},
        data:JSON.stringify({code:200,permissions:['ROLE_TEACHER'],data:{account}})})
    }
  }
  saveSession('teacher','fixture')
  const ctx=await workspace(session(),'ROLE_TEACHER','classes')
  assert.equal(await ctx.revalidate(),true)
  denied='user:read'
  assert.equal(await ctx.revalidate(),false)
  assert.equal(ctx.can('user:read'),false)
  account='another'
  assert.equal(await ctx.revalidate(),false)
  saveSession('other','changed')
  assert.equal(await ctx.revalidate(),false)
})

test('权限撤销后，旧响应不能恢复页面或允许后续请求', async () => {
  process.env.VITE_API_BASE_URL = '/api'
  let stored
  const requests = []
  globalThis.uni = {
    setStorageSync(k,v) { stored = v },
    getStorageSync() { return stored },
    request(options) { requests.push(options) }
  }
  saveSession('demo','fixture')
  const reply = (index,permissions) => requests[index].success({
    statusCode: 200, data: JSON.stringify({ code: 200, permissions, data: [] })
  })
  const opening = workspace(session(),'ROLE_TEACHER','classes')
  reply(0,['ROLE_TEACHER'])
  const ctx = await opening
  const first = ctx.call('class:read','/fixture')
  const second = ctx.call('class:read','/fixture')
  reply(2,['ROLE_STUDENT'])
  await assert.rejects(second,{ code: 403 })
  reply(1,['ROLE_TEACHER'])
  await assert.rejects(first,{ code: 403 })
  assert.equal(ctx.accessible,false)
  await assert.rejects(ctx.call('user:read','/fixture'),{ code: 403 })
  assert.equal(requests.length,3)
})

test('本地分页在筛选或末页清空后复位，旧详情不会重新显示', async () => {
  const rows = ref([1,2,3]), filter = ref('')
  const { page, visible, selected, detail, expand } = usePagedDetails(rows,[filter],2)
  let resolve
  const first = expand('first',() => new Promise(done => { resolve = done }))
  page.value = 2
  assert.deepEqual(visible.value,[3])
  await expand('second',async () => '新详情')
  resolve('旧详情')
  await first
  assert.equal(detail.value,'新详情')
  rows.value.pop()
  await nextTick()
  assert.equal(page.value,1)
  assert.equal(selected.value,'')
  await expand('first',async () => '详情')
  filter.value = '查询'
  assert.equal(detail.value,'')
})
