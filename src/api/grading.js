import {list} from '../utils/work.js'
import {staffExams,id} from './teaching.js'
import {answers,paper,questions} from './attempt.js'
import {imageUrl} from '../utils/answerImages.js'

export const modeNames={ONLINE:'在线答题',PHOTO:'整卷照片',CARD:'答题卡'}
export const chosen=copy=>Number(copy?.selected_flag)===1
export const marked=copy=>Number(copy?.is_marked)===1
export const canCollect=(ctx,e)=>ctx.role==='ROLE_TEACHER' && ctx.can('exam:read') && ctx.can('exam:collect') &&
  ['FORMAL_EXAM','CLASSROOM_PRACTICE'].includes(e.exam_type) && ['ONGOING','FINISHED'].includes(e.status) &&
  e.can_collect!==false && e.purpose!=='ADMISSION'
export function gradingChanges(ctx,exam,before){
  return ctx.call('exam:grade','/exam/v2/'+id(exam)+'/grading-changes',before?{before}:undefined,'GET')
}
export function lockReason(ctx,e,copy,regrade=false){
  if(!canCollect(ctx,e) || !ctx.can('exam:grade') || !ctx.can('exam:answers'))return '当前无批改权限'
  if(e.grading_mode==='ASSIGNED' || copy.grading_mode==='ASSIGNED')return '本场需在分配的批改任务中评分'
  if(!copy.submit_time || !chosen(copy))return '仅可批改已选用的答卷'
  if(copy.exam_ended!==true && copy.exam_ended!==1)return '考试尚未结束，暂不能批改'
  if(copy.sheet_purged_at)return '此答卷已清理'
  if(marked(copy) && !regrade)return '已完成评分，当前为只读'
  return ''
}

// PaperPhotoController.roster 返回每个学生的所有方式和未交占位行，人数按账号去重。
export function groupCopies(rows){
  const groups=new Map(),seen=new Set()
  for(const r of list(rows)){
    if(!r.student)throw new Error('收卷名单缺少学生账号')
    if(!groups.has(r.student))groups.set(r.student,{student:r.student,name:r.real_name || r.student,
      classes:(r.classes || []).map(g=>g.class_name).filter(Boolean).join('、'),copies:[]})
    const group=groups.get(r.student)
    if(!r.submit_time)continue
    const key=String(id(r.history_id))
    if(!Object.prototype.hasOwnProperty.call(modeNames,r.answer_mode) || seen.has(key))throw new Error('答卷方式或编号异常，请刷新')
    seen.add(key)
    group.copies.push(r)
    if(chosen(r)){
      if(group.current)throw new Error('有多份计分答卷，请先核对')
      group.current=r
    }
  }
  return Array.from(groups.values())
}
export async function roster(ctx,examId){
  const exam=(await staffExams(ctx)).find(r=>String(r.id)===String(examId))
  if(!exam || !canCollect(ctx,exam))throw Object.assign(new Error('场次不可收卷'),{code:403})
  const groups=groupCopies(await ctx.call('exam:collect','/exam/v2/'+id(exam.id)+'/photo-roster'))
  return {exam,groups}
}
export function findCopy(data,history){
  for(const group of data.groups){
    const copy=group.copies.find(c=>String(c.history_id)===String(history))
    if(copy)return {group,copy}
  }
  throw new Error('已交名单中没有这份答卷，请返回刷新')
}
export function canSelect(ctx,exam,group,copy){
  return canCollect(ctx,exam) && ctx.can('exam:answers') && group.copies.includes(copy) &&
    !!group.current && chosen(group.current) && !chosen(copy) && !!copy.submit_time &&
    group.current.student===copy.student &&
    ![exam.grading_mode,copy.grading_mode].includes('ASSIGNED')
}
export function selectCopy(ctx,exam,group,copy){
  if(!canSelect(ctx,exam,group,copy))throw new Error('答卷已变化或已开始批改，无法切换')
  return ctx.call('exam:collect','/exam/v2/'+id(exam.id)+'/collection',{
    history_id:id(copy.history_id),previous_id:id(group.current.history_id)
  })
}
export async function cardPages(ctx,history){
  const rows=await ctx.call('sheet:detail','/answer-sheets/histories/'+id(history)+'/pages')
  return list(rows).map(r=>({page_id:r.page_id,page_no:r.page_no}))
}
export async function cardImage(ctx,history,page){
  if(!/^[1-9]\d*$/.test(page))throw new Error('卡页编号异常')
  const result=await ctx.call('sheet:detail','/answer-sheets/histories/'+id(history)+'/pages/'+page+'/image',undefined,'GET',true)
  if(!result?.data?.byteLength)throw new Error('未读取到卡页')
  return imageUrl(result.data,'image/png')
}

export async function readCopy(ctx,copy){
  const history=copy.history_id
  const [doc,snapshot]=await Promise.all([paper(ctx,history),answers(ctx,history)])
  if(!snapshot?.submitted || !Number.isSafeInteger(snapshot.row_version) || snapshot.row_version<0 ||
    snapshot.row_version!==copy.row_version)throw new Error('答卷版本变化，请重新读取')
  const photo=copy.answer_mode==='PHOTO'
  if(photo!==!!snapshot.paper_images?.length || (copy.answer_mode==='CARD')!==!!snapshot.scan_card)
    throw new Error('答卷内容与作答方式不符，请核对')
  return buildMarking(doc,snapshot,photo)
}
function numberField(value,max,label,blank){
  if(max==null || !Number.isFinite(Number(max)) || Number(max)<0)throw new Error('题目分值缺失，请核对试卷')
  return {label,blank,max:Number(max),value:value==null?'':String(value)}
}
export function buildMarking(doc,snapshot,photo){
  const records=new Map(list(snapshot.items).map(r=>[String(r.question_id),r]))
  const items=questions(doc).map((q,i)=>{
    const r=records.get(String(q.question_id))
    const scores=photo && snapshot.paper_scores!=null?snapshot.paper_scores[q.question_id]:r?.grading
    const parts=q.parts.map(p=>{
      if(!p.response)return p
      const k=p.part_id,grade=scores?.[k],meta=r?.answer_meta?.[k]
      const zero=meta?.marking==='ZERO',limits=q.blank_scores?.[k]
      const fields=!zero && limits?p.response.blanks.map((b,j)=>
        numberField(grade?.blank_scores?.[b.blank_id],limits[b.blank_id],'第 '+(j+1)+' 空',b.blank_id)):
        [numberField(zero?0:grade?.score,q.unit_scores?.[k],'得分')]
      const feedback=grade?.feedback || ''
      return {...p,answer:r?.answers?.[k] || {},solution:q.solutions?.[k],zero,
        source:meta?.source,annotations:(r?.image_annotations || []).filter(a=>a.part_id===k),
        fields,feedback,initial:fields.map(f=>f.value),initialFeedback:feedback}
    })
    return {question_id:q.question_id,no:q.display_no || i+1,section:q.section,parts}
  })
  return {items,photo,reviewPending:snapshot.review_pending===true,purged:snapshot.purged===true,version:snapshot.row_version,visible:snapshot.results_visible===true,
    images:snapshot.paper_images || [],ink:snapshot.paper_annotations || {},instructions:doc.instructions || []}
}
// Web utils/examGrading.js 的 0.5 分步长，空白保留未评状态。
export function validField(f){
  return /^(?:\d+\.?\d*|\.\d+)$/.test(f.value) && Number(f.value)<=f.max && Number.isInteger(Number(f.value)*2)
}
export const changed=p=>p.feedback!==p.initialFeedback || p.fields.some((f,i)=>f.value!==p.initial[i])
export function gradeBody(model,finalize){
  if(!model.visible || (!finalize && !model.photo))throw new Error('当前答卷不支持此操作')
  const body={expected_version:model.version,questions:{},finalize}
  if(model.photo)body.paper_annotations=model.ink
  for(const q of model.items){
    for(const p of q.parts.filter(p=>p.fields)){
      const fields=p.fields.filter(f=>finalize || f.value!=='')
      if(!fields.length){
        if(p.feedback)throw new Error('请同时填写第 '+q.no+' 题分数')
        continue
      }
      if(fields.some(f=>!validField(f)) || (p.zero && fields.some(f=>Number(f.value)!==0)))
        throw new Error('请核对第 '+q.no+' 题分数，按 0.5 分递增且不超过满分')
      if(p.feedback.length>10000)throw new Error('评语请控制在一万字以内')
      if(!model.photo && !changed(p) && !p.zero)continue
      const mark={score:fields.reduce((sum,f)=>sum+Number(f.value),0),feedback:p.feedback}
      if(fields[0].blank!=null)mark.blank_scores=Object.fromEntries(fields.map(f=>[f.blank,Number(f.value)]))
      const parts=body.questions[q.question_id] ||= {}
      parts[p.part_id]=mark
    }
  }
  return body
}
export function sendGrade(ctx,copy,body,token){
  if(ctx.role!=='ROLE_TEACHER' || !['exam:read','exam:grade','exam:answers','exam:collect','question:read'].every(ctx.can) ||
    !chosen(copy) || (marked(copy) && body.regrade!==true) || !copy.submit_time || (copy.exam_ended!==true && copy.exam_ended!==1) ||
    copy.grading_mode==='ASSIGNED' || (!body.finalize && copy.answer_mode!=='PHOTO') ||
    body.expected_version!==copy.row_version || !token)throw new Error('请重新核对答卷和权限')
  return ctx.call('exam:grade','/exam/v2/histories/'+id(copy.history_id)+'/grading',body,'POST',false,undefined,token)
}
export function verified(copy,model,body){
  if(!chosen(copy) || model.version<=body.expected_version || (body.finalize && (!marked(copy) || copy.total_score==null)))return false
  if(body.finalize && !model.reviewPending){
    const fields=model.items.flatMap(q=>q.parts.flatMap(p=>p.fields || []))
    if(!fields.every(validField) || fields.reduce((sum,f)=>sum+Number(f.value),0)!==Number(copy.total_score))return false
  }
  const parts=new Map(model.items.map(q=>[String(q.question_id),q.parts]))
  return Object.entries(body.questions).every(([qid,marks])=>Object.entries(marks).every(([key,score])=>{
    const p=parts.get(qid)?.find(p=>p.part_id===key)
    if(!p || p.feedback!==score.feedback)return false
    return p.fields.every(f=>{
      const expected=f.blank==null?score.score:score.blank_scores?.[f.blank]
      return expected==null?f.value==='':f.value!=='' && Number(f.value)===expected
    })
  }))
}
