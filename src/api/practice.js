import { list } from '../utils/work.js'
import { id } from './teaching.js'

const options = data => Object.entries(data).map(([id,name]) => ({id,name}))
export async function subjectsAndGrades(ctx) {
  return Promise.all([
    ctx.call('question:read','/questions/getSubjectList').then(options),
    ctx.call('question:read','/questions/getGradeList').then(options)
  ])
}
export const knowledgeNames = ctx => ctx.call('question:read','/questions/getKnowledgePointList')
export async function points(ctx,subject,grade) {
  const nodes = await ctx.call('question:read','/questions/getKnowledgePointJson/' + id(subject) + '/' + id(grade))
  const flatten = (items,path) => list(items).flatMap(n => [{id:n.id,name:path+n.name},...flatten(n.children || [],path+n.name+' / ')])
  return flatten(nodes,'')
}
export function practiceUrl(result) {
  id(result.exam_history_id)
  return '/pages/attempt/attempt?feature=practice&exam=' + id(result.exam_id)
}
export async function exercise(ctx,subject,grade,point,level) {
  if (![1,2,3,4,5].includes(level)) throw new Error('请选择难度')
  return practiceUrl(await ctx.call('learning:exercise','/learning/selfExercise',{
    student:ctx.account,subject_id:id(subject),grade_id:id(grade),knowledge_point_ids:[id(point)],difficulty_levels:[level]
  }))
}
export async function redo(ctx,rows) {
  const subject = rows[0]?.subject_id
  if (!subject || rows.length>100 || rows.some(r => r.subject_id !== subject) ||
      new Set(rows.map(r=>String(r.question_id))).size!==rows.length) throw new Error('请选择同一学科的不重复题目，最多 100 题')
  return practiceUrl(await ctx.call('mistakes:review','/incorrectQuestion/review',{
    student:ctx.account,subject_id:id(subject),question_ids:rows.map(r=>id(r.question_id)),originals_only:true
  }))
}
export function saveNote(ctx,question,note,text) {
  if (!Array.isArray(note.strokes) || id(note.question_id)!==id(question) || !Number.isInteger(note.expected_version) ||
      note.expected_version<0 || text.length>5000) throw new Error('请核对笔记版本与长度')
  return ctx.call('mistakes:note','/incorrectQuestion/note',{
    question_id:id(question),expected_version:note.expected_version,text,strokes:note.strokes
  },'PUT')
}
