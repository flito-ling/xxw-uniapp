import { imageUrl } from '../utils/answerImages.js'
import { modes } from './attempt.js'

export const submittedSheet = row => (row.submitted_modes || '').split(',').includes('CARD')
export function canSheet(ctx,row){
  return ['FORMAL_EXAM','CLASSROOM_PRACTICE'].includes(row.exam_type) && !row.previous_enrollment &&
    modes(row).includes('CARD') && ['sheet:read','sheet:scan'].every(ctx.can)
}
function time(value){
  if(!value)return NaN
  const text=String(value).replace(' ','T')
  return Date.parse(/Z$|[+-]\d\d:\d\d$/.test(text)?text:text+'+08:00')
}
export function sheetOpen(row,config,now=Date.now()){
  return config?.enabled===true && !submittedSheet(row) && !row.previous_enrollment &&
    ['PUBLISHED','ONGOING','FINISHED'].includes(row.status) && now>=time(row.start_time) &&
    (config.recovery_deadline_at==null || now<time(config.recovery_deadline_at))
}
export const closed=task=>['EXPIRED','CANCELLED','CLEANED'].includes(task?.status)
export const ownPage=(page,card)=>page.student===card.student && page.card_id===card.card_id
const part=c=>c.question_id+':'+c.part_id
export const region=c=>part(c)+(c.segment!=null?':'+c.segment:'')
export const teacherOnly=c=>!c.confirmed && (['AMBIGUOUS','INVALID','UNREADABLE'].includes(c.detection) || c.marking==='ZERO')
export function readiness(task,card){
  if(!task || closed(task) || !task.can_manage_task)return {reason:'请先上传本人答题卡'}
  if(task.jobs.some(j=>['QUEUED','RUNNING'].includes(j.status)))return {reason:'正在识别，请稍后刷新'}
  if(task.jobs.some(j=>j.status==='FAILED'))return {reason:'请先处理识别失败的照片'}
  const pages=task.pages.filter(p=>p.status!=='DISCARDED')
  if(pages.some(p=>!ownPage(p,card)))return {reason:'有页面未匹配本卡，请联系老师核对'}
  const numbers=pages.map(p=>p.page_no)
  if(new Set(numbers).size!==numbers.length)return {reason:'有重复页，请核对后丢弃多余页'}
  if(!Number.isInteger(card.page_count) || card.page_count<1 || numbers.some(n=>!Number.isInteger(n)||n<1||n>card.page_count))
    return {reason:'页码异常，请联系老师'}
  const missing=Array.from({length:card.page_count},(_,i)=>i+1).filter(n=>!numbers.includes(n))
  if(missing.length)return {reason:'还缺第 '+missing.join('、')+' 页'}
  const items=pages.flatMap(p=>p.candidates || [])
  if(pages.some(p=>!['REVIEWED','APPLIED'].includes(p.status)) || items.some(c=>!c.confirmed))
    return {reason:'请逐页核对识别结果'}
  const parts=items.filter(c=>!c.continuation).map(part)
  if(!parts.length || new Set(parts).size!==parts.length || new Set(items.map(region)).size!==items.length ||
    items.some(c=>!c.question_id || !c.part_id || !parts.includes(part(c))))return {reason:'答题区域不完整或重复，请联系老师'}
  return {parts}
}
export function choices(c){
  if(!c.bubbles)return []
  return c.kind==='boolean'?[true,false]:(c.options || [])
}
export function selected(c,answer=c.answer){
  if(c.kind==='boolean')return typeof answer?.value==='boolean'?[answer.value]:[]
  return answer?.option_ids || []
}
export function choiceLabel(c,id){
  return c.kind==='boolean'?(id?'正确':'错误'):String.fromCharCode(65+choices(c).indexOf(id))
}
export function reviewBody(page,edits){
  if(page.status!=='DETECTED' || !page.candidates?.length)throw new Error('请刷新后再核对')
  const answers={}
  for(const c of page.candidates){
    if(c.confirmed)continue
    const key=region(c)
    if(teacherOnly(c) || Object.prototype.hasOwnProperty.call(answers,key))throw new Error('识别结果需老师核对')
    if(!c.bubbles){answers[key]={};continue}
    const ids=edits[key] ?? selected(c)
    if(!Array.isArray(ids) || !['boolean','single_choice','multiple_choice'].includes(c.kind) ||
      (c.kind!=='multiple_choice' && ids.length>1) || new Set(ids).size!==ids.length ||
      ids.some(id=>!choices(c).includes(id)))throw new Error('选项异常，请重新核对')
    answers[key]={answer:c.kind==='boolean'?{kind:c.kind,value:ids[0]??null}:{kind:c.kind,option_ids:ids}}
  }
  if(!Object.keys(answers).length)throw new Error('没有待核对的答案')
  return {...version(page),answers}
}
function id(value){
  if(!/^[1-9]\d*$/.test(value) || (typeof value==='number' && !Number.isSafeInteger(value)))throw new Error('答题卡编号异常')
  return String(value)
}
function version(row){
  if(!Number.isSafeInteger(row.row_version) || row.row_version<0)throw new Error('版本异常，请刷新')
  return {expected_version:row.row_version}
}
export const key=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
export const configFor=(ctx,exam)=>ctx.call('sheet:read','/answer-sheets/exams/'+id(exam)+'/config')
export const cardsFor=(ctx,exam)=>ctx.call('sheet:read','/answer-sheets/exams/'+id(exam)+'/cards')
export const scansFor=(ctx,exam)=>ctx.call('sheet:scan','/answer-sheets/exams/'+id(exam)+'/scans')
export async function taskFor(ctx,task){
  const result=await ctx.call('sheet:scan','/answer-sheets/scans/'+id(task))
  if(result?.task_id!==task || !result.can_manage_task || !Array.isArray(result.pages) || !Array.isArray(result.jobs))
    throw new Error('当前识别任务不可用')
  return result
}
export async function createScan(ctx,exam,token){
  const data=await ctx.call('sheet:scan','/answer-sheets/exams/'+id(exam)+'/scans',{},'POST',false,undefined,token)
  return id(data?.task_id)
}
export async function sendPage(ctx,task,file){
  if(!file.path || !(file.size>0 && file.size<=104857600))throw new Error('请选择不超过 100 MB 的照片')
  const result=await ctx.call('sheet:scan','/answer-sheets/scans/'+id(task)+'/files?compact=true',undefined,'POST',false,file.path)
  if(result?.accepted!==true)throw new Error('尚未确认照片接收，请刷新核对')
}
export const retryJob=(ctx,j)=>ctx.call('sheet:scan','/answer-sheets/jobs/'+id(j.job_id)+'/retry',version(j))
export const discardJob=(ctx,j)=>ctx.call('sheet:scan','/answer-sheets/jobs/'+id(j.job_id)+'/discard',version(j))
export const discardPage=(ctx,p)=>ctx.call('sheet:review','/answer-sheets/pages/'+id(p.page_id)+'/discard',version(p))
export async function pageImage(ctx,p){
  const result=await ctx.call('sheet:review','/answer-sheets/pages/'+id(p.page_id)+'/image',undefined,'GET',true)
  if(!result?.data?.byteLength)throw new Error('无法读取原图')
  return imageUrl(result.data,'image/png')
}
export const reviewPage=(ctx,p,edits)=>ctx.call('sheet:review','/answer-sheets/pages/'+id(p.page_id)+'/review',reviewBody(p,edits),'PUT')
export async function previewSheet(ctx,task,card){
  const {reason,parts}=readiness(task,card)
  if(reason)throw new Error(reason)
  const preview=await ctx.call('sheet:apply','/answer-sheets/scans/'+id(task.task_id)+'/cards/'+id(card.card_id)+'/merge-preview',
    {selected_parts:parts,submit:true})
  if(preview?.requires_teacher_confirmation!==false || preview.changes?.some(c=>c.replaces_existing))
    throw new Error('已有答案，需要老师确认，无法自行覆盖')
  // 同一个手写框可对应多个小问。服务端仅在预览和应用时展开关联小问。
  const expanded=new Set(parts)
  for(const p of task.pages.filter(p=>p.status!=='DISCARDED')){
    for(const c of p.candidates || [])for(const extra of c.merged_parts || [])expanded.add(c.question_id+':'+extra)
  }
  if(typeof preview.confirmation_hash!=='string' || !preview.confirmation_hash || !Array.isArray(preview.changes) ||
    preview.changes.some(c=>!expanded.has(c.part)))
    throw new Error('请重新核对交卷预览')
  return {...preview,parts,total:expanded.size,task:task.task_id,card:card.card_id}
}
export function applySheet(ctx,preview,token){
  const body={selected_parts:preview.parts,submit:true,confirmation_hash:preview.confirmation_hash}
  return ctx.call('sheet:apply','/answer-sheets/scans/'+id(preview.task)+'/cards/'+id(preview.card)+'/apply',body,'POST',false,undefined,token)
}
