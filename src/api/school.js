import { list } from '../utils/work.js'
import { occursOnDate } from '../utils/calendar.js'

export const getClassList = ctx => ctx.call('class:read','/class/getClassList').then(list)
// Web src/api/class.js normalizeClassStudentInfo，按同一顺序配对，不保留无关个人资料。
export async function students(ctx, id) {
  const data = await ctx.call('class:read','/class/getStudentList/' + id)
  if (list(data.students).length !== list(data.status).length) throw new Error('班级名单与状态不一致')
  return data.students.map(({ account, real_name }, i) => ({ account, real_name, status: data.status[i] }))
}

export async function myClasses(ctx) {
  const classes = await getClassList(ctx)
  const mine = []
  // 与 Web getClassListByAccount 相同的账号匹配，限制并发量。
  for (let i = 0; i < classes.length; i += 4) {
    const batch = await Promise.all(classes.slice(i, i + 4).map(async item => {
      const members = ctx.student ? await students(ctx, item.id)
        : list(await ctx.call('class:read','/class/getTeacherList/' + item.id))
      return members.some(m => m.account === ctx.account) ? item : null
    }))
    mine.push(...batch.filter(Boolean))
  }
  return mine
}

export async function studentDetail(ctx, account) {
  const rows = list(await ctx.call('user:read','/user/getStudent',{ account }))
  const match = rows.find(s => s.account === account)
  if (!match) throw new Error('未找到该学生的资料')
  let grade
  if (match.grade_id && ctx.can('question:read')) {
    const grades = await ctx.call('question:read','/questions/getGradeList')
    grade = grades[match.grade_id]
  }
  return { id:match.id, phone: match.phone, school: match.from_school, grade }
}

// 对照 Web src/utils/timetable.js matrix，按班级账号去重。
export function timetableRows(data) {
  const campuses = new Map(list(data.schools).map(s => [s.id,s.name]))
  const roster = new Map()
  for (const member of list(data.members)) {
    if (!roster.has(member.class_id)) roster.set(member.class_id,new Map())
    roster.get(member.class_id).set(member.account,member.real_name)
  }
  return list(data.lessons).map(item => {
    const members = roster.get(item.class_id) || new Map()
    return { ...item, classroom_name: item.room_name || '未分配教室',
      school_name: campuses.get(item.school_id) || '校区未设置',
      members: [...members].flat().join(' '), size: members.size }
  })
}

export async function lessons(ctx, days, teacherOnly = false, historical = false) {
  const start = days[0], end = days[days.length - 1]
  if (ctx.key === 'timetable' || (ctx.key === 'home' && ctx.manager)) {
    const data = await ctx.call('schedule:read','/course/workbench/timetable?start=' + start + '&end=' + end)
    return timetableRows(data)
  }
  const filter = { start_date: start, end_date: end, status: ['ACTIVE'] }
  if (teacherOnly) filter.teacher = ctx.account
  if (historical) filter.status.push('ENDED')
  // ScheduleService.select 已按登录人约束。管理身份叠加时再按本人班级收窄。
  const [classes, records] = await Promise.all([
    ctx.manager ? myClasses(ctx) : getClassList(ctx),
    ctx.call('schedule:read','/course/selectArrangedCourse',filter)
  ])
  const names = new Map(classes.map(c => [String(c.id), c.class_name]))
  const rows = []
  for (const { arranged_course_info: item, course_info: course } of list(records)) {
    if (!names.has(item.class_id) || (teacherOnly && item.teacher !== ctx.account)) continue
    for (const day of days) {
      if (occursOnDate(item, day)) rows.push({ ...item, day,
        class_name: names.get(item.class_id), course_name: course.name })
    }
  }
  return rows.sort((a,b) => (a.day + a.start_time).localeCompare(b.day + b.start_time))
}
