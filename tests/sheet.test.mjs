import {test} from 'node:test'
import assert from 'node:assert/strict'
import {canSheet,sheetOpen,readiness,reviewBody,previewSheet,applySheet,createScan,taskFor,sendPage,
  retryJob,discardPage,discardJob} from '../src/api/sheet.js'
import {attachPicture,choosePicture,uploadAnswer} from '../src/api/photo.js'
import {personalAnalysis} from '../src/api/teaching.js'
import {imageUrl,releaseImage} from '../src/utils/answerImages.js'

const exam={exam_type:'FORMAL_EXAM',answer_modes:'ONLINE,CARD',submitted_modes:'ONLINE',status:'FINISHED',start_time:'2026-02-03 10:00:00'}
const config={enabled:true,recovery_deadline_at:'2026-02-03T12:00:00+08:00'}
const card={student:'demo',card_id:'8',page_count:2}
const item={question_id:'1',part_id:'a',confirmed:true,segment:1}
const first={...card,page_id:'1',status:'REVIEWED',candidates:[item],page_no:1}
const second={...first,page_id:'2',page_no:2,candidates:[{...item,segment:2,continuation:true}]}
const task={task_id:'9007199254740993',can_manage_task:true,status:'REVIEW',jobs:[],pages:[first,second]}
test('答题卡受回收期、当前学籍、方式和权限限制，线上交卷不阻塞回收',()=>{
  const now=Date.parse('2026-02-03T02:00:00Z')
  assert.ok(canSheet({can:()=>true},exam))
  assert.equal(canSheet({can:op=>op!=='sheet:scan'},exam),false)
  assert.equal(canSheet({can:()=>true},{...exam,answer_modes:'ONLINE'}),false)
  assert.ok(sheetOpen(exam,config,now))
  assert.equal(sheetOpen(exam,config,now-1),false)
  assert.equal(sheetOpen(exam,config,now+7200000),false)
  assert.equal(sheetOpen(exam,{enabled:false},now),false)
  for(const change of [{start_time:null},{status:'DRAFT'},{submitted_modes:'CARD'},{previous_enrollment:true}])
    assert.equal(sheetOpen({...exam,...change},config,now),false)
})
test('跨页续答合并为一个小问，拒绝缺页、重复页、重复区域、他人卡和未完成任务',()=>{
  assert.deepEqual(readiness(task,card),{parts:['1:a']})
  for(const change of [{pages:[first]},{pages:[first,first]},{pages:[first,{...second,candidates:[item]}]},
    {pages:[first,{...second,student:'other'}]},{pages:[first,{...second,status:'DETECTED'}]},
    {pages:[first,{...second,candidates:[{...item,segment:2,confirmed:false}]}]},
    {status:'CANCELLED'},{can_manage_task:false},...['RUNNING','FAILED','QUEUED'].map(status=>({jobs:[{status}]}))])
    assert.ok(readiness({...task,...change},card).reason)
})
test('复核保留手写及已确认区域，允许更正多选、判断和空白，拒绝模糊及非法选项',()=>{
  const choice={question_id:'2',part_id:'b',kind:'multiple_choice',bubbles:[],options:['x','y']}
  const bool={...choice,kind:'boolean',part_id:'c',answer:{value:false}}
  const page={status:'DETECTED',row_version:4,candidates:[item,{...item,segment:2,confirmed:false},choice,bool]}
  assert.deepEqual(reviewBody(page,{'2:b':['x','y']}),{expected_version:4,answers:{
    '1:a:2':{},'2:b':{answer:{kind:'multiple_choice',option_ids:['x','y']}},'2:c':{answer:{kind:'boolean',value:false}}
  }})
  assert.equal(reviewBody(page,{'2:c':[]}).answers['2:c'].answer.value,null)
  for(const ids of [['z'],['x','x']])assert.throws(()=>reviewBody(page,{'2:b':ids}))
  for(const detection of ['INVALID','AMBIGUOUS','UNREADABLE'])
    assert.throws(()=>reviewBody({...page,candidates:[{...choice,detection}]},{}),/老师/)
})
test('合并预览不可覆盖已有答卷，提交绑定原选择、版本指纹和幂等键',async()=>{
  const preview={changes:[{part:'1:a',replaces_existing:false}],requires_teacher_confirmation:false,confirmation_hash:'v'}
  for(const patch of [{requires_teacher_confirmation:true},{changes:[{part:'1:a',replaces_existing:true}]},{confirmation_hash:null}])
    await assert.rejects(previewSheet({call:async()=>({...preview,...patch})},task,card))
  const calls=[],ctx={call:async(...args)=>{calls.push(args);return preview}}
  const valid=await previewSheet(ctx,task,card)
  await applySheet(ctx,valid,'sticky')
  assert.equal(calls[1][1],'/answer-sheets/scans/9007199254740993/cards/8/apply')
  assert.deepEqual(calls[1][2],{selected_parts:['1:a'],submit:true,confirmation_hash:'v'})
  assert.equal(calls[1][6],'sticky')
})
test('合并书写区域允许后台展开关联小问，但不接受陌生题号',async()=>{
  const combined={...task,pages:[{...first,candidates:[{...item,merged_parts:['b']}]},second]}
  const ctx={call:async()=>({requires_teacher_confirmation:false,confirmation_hash:'same',changes:[{part:'1:b'}]})}
  const preview=await previewSheet(ctx,combined,card)
  assert.equal(preview.total,2)
  assert.deepEqual(preview.parts,['1:a'])
  await assert.rejects(previewSheet(ctx,task,card))
})
test('上传仅认接收回执，任务归属与版本校验，识别失败可重试或丢弃',async()=>{
  const calls=[],ctx={call:async(...args)=>{calls.push(args);return task}}
  assert.equal(await createScan(ctx,'1','sticky'),task.task_id)
  assert.equal(calls[0][6],'sticky')
  await assert.rejects(taskFor(ctx,'3'))
  await assert.rejects(sendPage(ctx,task.task_id,{path:'p',size:1}),/接收/)
  await retryJob(ctx,{job_id:'7',row_version:1})
  await discardJob(ctx,{job_id:'9',row_version:2})
  await discardPage(ctx,{page_id:'11',row_version:3})
  assert.deepEqual(calls.slice(-3).map(r=>r[2].expected_version),[1,2,3])
})
test('主观题文字与多张图并存，不能重复或越限，权限不足不发上传请求',async()=>{
  const original={text:'步骤',asset_ids:['old']}
  assert.deepEqual(attachPicture(original,'new'),{kind:'text',text:'步骤',asset_ids:['old','new']})
  assert.throws(()=>attachPicture(original,'old'))
  assert.throws(()=>attachPicture({asset_ids:Array(10)},'new'))
  await assert.rejects(uploadAnswer({can:()=>false},1,{path:'x',size:1}),/账号/)
})
test('拍照取消、类型与大小保护，卡页保留原图，主观题请求压缩',async()=>{
  const prior=globalThis.uni
  try{
    globalThis.uni={chooseImage:o=>o.fail({errMsg:'chooseImage:fail cancel'})}
    assert.equal(await choosePicture(),null)
    globalThis.uni.chooseImage=o=>o.success({tempFiles:[{path:'x',size:11*1024*1024,type:'image/png'}]})
    await assert.rejects(choosePicture(),/10 MB/)
    assert.equal((await choosePicture(true)).path,'x')
    globalThis.uni.chooseImage=o=>o.success({tempFiles:[{path:'x',size:1,type:'image/gif'}]})
    await assert.rejects(choosePicture(),/PNG/)
  }finally{globalThis.uni=prior}
})
test('微信原图使用短地址，退出后释放内存',()=>{
  const prior=globalThis.wx,removed=[]
  try{
    globalThis.wx={createBufferURL:()=> 'wxfile://buffer',revokeBufferURL:v=>removed.push(v)}
    const url=imageUrl(new ArrayBuffer(1024),'image/png')
    releaseImage(url)
    assert.deepEqual(removed,['wxfile://buffer'])
  }finally{globalThis.wx=prior}
})
test('个人学情只读本人，全量范围不发送非法的 exam_limit',async()=>{
  const calls=[],ctx={account:'demo',call:async(op,path,body)=>{calls.push(body);return {summary:{exam_count:0}}}}
  await personalAnalysis(ctx,1);await personalAnalysis(ctx,0)
  assert.deepEqual(calls,[{student:'demo',exam_limit:1},{student:'demo'}])
  await assert.rejects(personalAnalysis({...ctx,call:async()=>({student:{account:'other'},summary:{}})},3))
})
