import { list } from '../utils/work.js'
import { history, attendanceDetail } from './attendance.js'

export function id(value) {
  if (!/^[1-9]\d*$/.test(value) || Number(value)>2147483647) throw new Error('业务编号无效，请刷新')
  return Number(value)
}
export async function personalAnalysis(ctx,limit){
  const result=await analyses(ctx,ctx.account,undefined,limit)
  if(!result?.summary || (result.student && result.student.account!==ctx.account))throw new Error('学情信息异常，请重新查询')
  return result
}
export const staffExams = ctx => ctx.call('exam:read','/exam/getExamList/staff/' + encodeURIComponent(ctx.account)).then(list)
export async function participation(ctx,exam) {
  const [missing,records] = await Promise.all([
    ctx.call('exam:read','/exam/' + id(exam.id) + '/unsubmitted-students'),
    ctx.can('exam:history') ? ctx.call('exam:history','/exam/getExamHistoryByStaff/' + encodeURIComponent(ctx.account)) : null
  ])
  return { missing:list(missing), submitted: records === null ? null : list(records).filter(h =>
    String(h.exam_id) === String(exam.id) && h.submit_time) }
}
export const publishable = (ctx,e) => e.created_by === ctx.account && e.exam_type === 'CLASSROOM_PRACTICE' &&
  e.status === 'DRAFT' && e.purpose !== 'ADMISSION' && !!e.start_time && e.duration > 0
export async function publish(ctx,exam,group,mode) {
  if (!publishable(ctx,exam) || !['ONLINE','CARD','PHOTO'].includes(mode)) throw new Error('请核对作业草稿和作答方式')
  await ctx.call('exam:publish','/exam/publishExam',{
    // 省略 students 代表全班在读学生。空数组会让服务端将名单交集缩至零人。
    exam_id:id(exam.id), class_ids:[id(group.id)], answer_modes:[mode], purpose:'TEACHING'
  })
}
export const staffList = ctx => ctx.call('user:read','/user/getStaffList').then(list)
export const analyses = (ctx,student,group,limit=3) => student
  ? ctx.call('analysis:students','/analysis/teacher/students',{student,...(limit?{exam_limit:limit}:{})})
  : ctx.call('analysis:classes','/analysis/teacher/classes',{class_ids:[id(group)],exam_limit:3})

export const methods = { phone:'电话', WECHAT:'微信', IN_PERSON:'面谈', COUNTER:'前台', QQ:'QQ' }
export const people = { PARENT:'家长', STUDENT:'学生' }
export const photoPattern = /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+=*$/
export async function follows(ctx,studentId) {
  const rows = list(await ctx.call('user:read','/user/getStudentFollowUpRecord/' + id(studentId)))
  if (rows.some(r => id(r.student_id) !== id(studentId))) throw new Error('跟进记录与学生不匹配')
  return rows.map(r => ({...r, images:(r.images || []).filter(v => photoPattern.test(v))}))
}
export async function addFollow(ctx,studentId,person,method,text,photo) {
  if (!Object.hasOwn(methods,method) || !Object.hasOwn(people,person) || !text.trim()) throw new Error('请填写沟通信息')
  if (photo && (!photoPattern.test(photo) || photo.length > 1000000)) throw new Error('请使用小于 730 KB 的 JPG 或 PNG 图片')
  return ctx.call('user:follow','/user/uploadStudentFollowUpRecord',{
    student_id:id(studentId), contact_method:method, contact_person:person, content:text.trim(), images:photo?[photo]:[]
  })
}

export async function missed(ctx,account) {
  const rows = list(await ctx.call('attendance:read','/attendance/getAbsentRecord/' + encodeURIComponent(account)))
  return rows.filter(r => r.student === account && ['ABSENT','LEAVE'].includes(r.status) && !r.makeup_attendance_id)
}
export async function makeupChoices(ctx,absence,day) {
  const [originals,targets] = await Promise.all([history(ctx,{id:id(absence.attendance_id)}), history(ctx,{attendance_date:day})])
  const source = originals.find(a => a.id === absence.attendance_id)
  if (!source) throw new Error('找不到有权限的原考勤单')
  return {source, targets: targets.filter(t => t.class_id !== source.class_id && t.attendance_date===day &&
    t.attendance_date >= source.attendance_date)}
}
export function makeupData(record,source,target,remark) {
  const versions = [record.version,source.version,target.version]
  if (versions.some(v => !Number.isInteger(v) || v<0) || record.attendance_id !== source.id ||
      !record.student || !['LEAVE','ABSENT'].includes(record.status) || record.makeup_attendance_id ||
      target.class_id === source.class_id || target.attendance_date < source.attendance_date) {
    throw new Error('请重新核对缺勤记录和目标课节')
  }
  return { student:record.student,original_attendance_id:id(source.id),attendance_id:id(target.id),
    original_attendance_record_version:record.version,original_attendance_version:source.version,
    attendance_version:target.version,remark:remark.trim() || record.remark || '' }
}
export async function makeup(ctx,record,source,target,remark) {
  const data = makeupData(record,source,target,remark)
  const roster = await attendanceDetail(ctx,target)
  if (roster.some(r => r.student === record.student)) throw new Error('目标课节已有该学生，不能重复补课')
  await ctx.call('attendance:makeup','/attendance/crossClassMakeup',data)
}
export async function confirmedMakeup(ctx,record,target) {
  const rows = await attendanceDetail(ctx,target)
  return rows.some(r => r.student === record.student && r.status === 'MAKEUP' && r.makeup_attendance_id === record.attendance_id)
}
