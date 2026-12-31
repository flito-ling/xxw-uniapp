import { request } from '../utils/request.js'
// 普通微信生产包单独启用，显式的跨平台配置仍可用于联调或关闭入口。
const weixinPortal = process.env.UNI_PLATFORM === 'mp-weixin' ? import.meta.env?.VITE_MP_PARENT_PORTAL : undefined
export const portalEnabled = (import.meta.env?.VITE_PARENT_PORTAL ?? weixinPortal) === 'true'

function segment(value){
  if(typeof value!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(value))throw new Error('无效的家长资源')
  return value
}
function check(token){
  if(!portalEnabled || !token?.startsWith('pg_'))throw new Error('请先微信登录')
}
export async function loginParent(code){
  if(!portalEnabled || !code)throw new Error('请通过微信登录')
  const {data}=await request('/parent/v1/session',{auth:false,method:'POST',data:{code}})
  check(data?.token)
  return data
}
export function parentApi(token){
  check(token)
  return {
    logout:()=>request('/parent/v1/logout',{method:'POST',token}),
    students:()=>request('/parent/v1/students',{token}),
    bind:(code,confirm)=>request('/parent/v1/bindings',{method:'POST',token,data:{code,confirm}}),
    unbind:id=>request('/parent/v1/bindings/'+segment(id),{method:'DELETE',token}),
    home:id=>request('/parent/v1/students/'+segment(id)+'/home',{token}),
    subscribe:(id,template)=>request('/parent/v1/students/'+segment(id)+'/subscription',{method:'PUT',token,data:{template}}),
    detail:(id,f)=>request('/parent/v1/students/'+segment(id)+'/feedbacks/'+segment(f),{token}),
    receipt:(id,f,action)=>request('/parent/v1/students/'+segment(id)+'/feedbacks/'+segment(f)+'/receipt',{token,method:'PUT',data:{action}}),
    file:(id,f)=>request('/parent/v1/students/'+segment(id)+'/feedbacks/'+segment(f)+'/file',{token})
  }
}

export function balances(rows){
  const latest=new Map()
  for(const item of rows)if(!latest.has(item.course_id))latest.set(item.course_id,item)
  return [...latest.values()]
}
export const receiptNames={ACKNOWLEDGED:'已确认',REQUEST_CONTACT:'希望沟通'}
export const labels={PRESENT:'出勤',ABSENT:'缺勤',LEAVE:'请假',LATE:'迟到',MAKEUP:'补课',SUSPENDED:'休学'}
export function attachmentType(name){
  const ext=String(name).split('.').pop().toLowerCase()
  if(!['png','jpeg','jpg','pdf'].includes(ext))throw new Error('仅支持图片或 PDF')
  return ext
}

export function issueInvite(ctx,student){
  return ctx.call('','/family-school/invite',{student_id:Number(student)})
}
export function feedbackStatus(ctx,history){
  return ctx.call('','/family-school/feedback/'+segment(String(history)))
}
export function publishFeedback(ctx,history,body,attachment){
  return ctx.call('','/family-school/publish',{history:Number(history),body,file_name:attachment?.name,content:attachment?.content})
}
export function withdrawFeedback(ctx,id){
  return ctx.call('','/family-school/feedback/'+segment(id),undefined,'DELETE')
}
