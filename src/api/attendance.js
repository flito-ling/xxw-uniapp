import { list } from '../utils/work.js'
import { today } from '../utils/calendar.js'
import { students } from './school.js'

export const statuses = { PRESENT: '出勤', LATE: '迟到', LEAVE: '请假', ABSENT: '缺勤',
  SUSPENDED: '休学', MAKEUP: '补课' }

export function now() {
  const d = new Date()
  return today() + ' ' + [d.getHours(),d.getMinutes(),d.getSeconds()].map(v => String(v).padStart(2,'0')).join(':')
}

// Web src/api/attendance.js buildAttendanceCheckPayload
export function buildAttendanceCheckPayload(row, day) {
  return { class_id: Number(row.class_id), course_id: Number(row.course_id),
    class_course_id: Number(row.id), attendance_date: day }
}

export const history = (ctx, query) =>
  ctx.call('attendance:read','/attendance/getAttendanceInfo',query).then(list)

export async function absences(ctx) {
  const rows = list(await ctx.call('attendance:read','/attendance/getAbsentRecord/' + encodeURIComponent(ctx.account)))
  if (rows.some(r => r.student !== ctx.account || !['ABSENT','LEAVE'].includes(r.status))) {
    throw new Error('考勤记录与当前账号或查询范围不符')
  }
  return rows
}

export async function attendanceDetail(ctx, row) {
  const data = list(await ctx.call('attendance:detail','/attendance/getAttendanceRecordInfo/' + row.id))
  const roster = await students(ctx, row.class_id)
  const names = new Map(roster.map(s => [s.account,s.real_name]))
  return data.map(r => ({ ...r, name: names.get(r.student) || r.student }))
}

export async function draft(ctx, query) {
  if (query.attendance_date !== today()) throw new Error('只能为今日有效课节签到')
  await ctx.call('attendance:start','/attendance/checkIsAttendanceAvailable',query)
  const rows = (await students(ctx, query.class_id)).filter(s => s.status !== 'COMPLETED' && s.status !== 'DELETED')
  if (rows.some(s => !['ENROLLED','ABSENT','SUSPENDED','disabled'].includes(s.status))) {
    throw new Error('班级名单状态异常，请刷新')
  }
  if (!rows.some(s => s.status === 'ENROLLED')) throw new Error('班级暂无在读学生')
  return rows.map(s => ({ student: s.account, name: s.real_name || s.account, remark: '',
    status: ['SUSPENDED','ABSENT','disabled'].includes(s.status) ? 'SUSPENDED' : 'ABSENT' }))
}

export function submit(ctx, query, start, rows) {
  if (query.attendance_date !== today()) throw new Error('日期已变化，请重新查询')
  if (!rows.length || rows.some(r => !r.student || !Object.hasOwnProperty.call(statuses,r.status) || r.status === 'MAKEUP')) {
    throw new Error('考勤名单或状态异常')
  }
  return ctx.call('attendance:start','/attendance/startAttendance',{
    attendance: { ...query, teacher: ctx.account, start_time: start, end_time: now() },
    attendance_records: rows.map(r => ({ student: r.student, status: r.status,
      remark: r.remark.trim() || null, original_class_id: query.class_id }))
  })
}
