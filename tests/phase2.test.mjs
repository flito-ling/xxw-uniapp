import test from 'node:test'
import assert from 'node:assert/strict'
import { exercise, points, redo, saveNote } from '../src/api/practice.js'
import { addFollow, follows, makeupData, makeup, confirmedMakeup, participation, publish, analyses } from '../src/api/teaching.js'
import { canResume,deadline } from '../src/api/attempt.js'

function fixture(data) {
  const calls=[]
  return {account:'demo',calls,can:()=>true,call:async (...args)=>{
    calls.push(args)
    return typeof data==='function'?data(...args):data
  }}
}

test('自主练习按年级学科展开知识点并使用生成的场次，不重复开考',async()=>{
  const tree=fixture([{id:'1',name:'函数',children:[{id:'2',name:'图像'}]}])
  assert.equal((await points(tree,'3','4'))[1].name,'函数 / 图像')
  const ctx=fixture({exam_id:'8',exam_history_id:'10'})
  assert.match(await exercise(ctx,'3','4','2',5),/practice&exam=8$/)
  assert.deepEqual(ctx.calls[0][2],{subject_id:3,grade_id:4,student:'demo',knowledge_point_ids:[2],difficulty_levels:[5]})
  await assert.rejects(exercise(ctx,1,2,3,6))
  assert.equal(ctx.calls.length,1)
})
test('重做仅允许同科，指定原题且不倒计时，拒绝越权和重复提交',async()=>{
  const ctx=fixture({exam_id:4,exam_history_id:5})
  const r={question_id:'7',subject_id:'1'}
  await assert.rejects(redo(ctx,[r,{question_id:'6',subject_id:'2'}]))
  await redo(ctx,[r])
  assert.deepEqual(ctx.calls[0][2],{student:'demo',subject_id:1,question_ids:[7],originals_only:true})
  const exam={exam_type:'REVIEW',status:'FINISHED',duration:1,start_time:'2025-12-01 12:00:00'}
  assert.equal(deadline(exam,{},0),Infinity)
  assert.ok(canResume(ctx,exam))
  assert.ok(!canResume(ctx,{...exam,participated:true}))
  assert.ok(!canResume({can:()=>false},exam))
})
test('笔记提交保留原笔迹与版本，缺少版本或笔迹停止写入',async()=>{
  const ctx=fixture(null)
  const note={question_id:'3',expected_version:2,strokes:[{area:'pad',pen:'red',points:[[1,2]]}]}
  await saveNote(ctx,'3',note,'补充')
  assert.deepEqual(ctx.calls[0].slice(2),[{...note,question_id:3,text:'补充'},'PUT'])
  assert.throws(()=>saveNote(ctx,3,{...note,strokes:null},''))
  assert.throws(()=>saveNote(ctx,3,{...note,expected_version:undefined},''))
})
test('发布本人课堂作业到班级，全班发布不能传空学生数组',async()=>{
  const ctx=fixture(null)
  const e={id:'9',created_by:'demo',exam_type:'CLASSROOM_PRACTICE',duration:10,start_time:'2026-12-01 12:00:00',status:'DRAFT'}
  await publish(ctx,e,{id:'1'},'ONLINE')
  assert.deepEqual(ctx.calls[0][2],{exam_id:9,class_ids:[1],answer_modes:['ONLINE'],purpose:'TEACHING'})
  for(const change of [{created_by:'other'},{status:'ONGOING'},{exam_type:'FORMAL_EXAM'}]){
    await assert.rejects(publish(ctx,{...e,...change},{id:1},'ONLINE'))
  }
  assert.equal(ctx.calls.length,1)
})
test('未交名单独立查询，只展示本场已提交的成绩',async()=>{
  const ctx=fixture(op=>op==='exam:history'?[{exam_id:'2',submit_time:'ok'},{exam_id:'3',submit_time:'ok'},{exam_id:'2'}]:[{account:'a'}])
  const report=await participation(ctx,{id:'2'})
  assert.equal(report.submitted.length,1)
  assert.equal(report.missing.length,1)
  ctx.can=()=>false
  assert.equal((await participation(ctx,{id:'2'})).submitted,null)
})
test('跨班补课带三处版本，拒绝同班、早于原课、缺版本或重复考勤',async()=>{
  const r={attendance_id:'1',status:'ABSENT',student:'a',version:0}
  const s={id:'1',class_id:'3',version:1,attendance_date:'2026-12-01'}
  const t={id:'2',class_id:'4',version:2,attendance_date:'2026-12-02'}
  assert.deepEqual(makeupData(r,s,t,''),{student:'a',original_attendance_id:1,attendance_id:2,original_attendance_record_version:0,
    original_attendance_version:1,attendance_version:2,remark:''})
  for(const change of [{class_id:'3'},{attendance_date:'2026-11-30'},{version:null}])assert.throws(()=>makeupData(r,s,{...t,...change},''))
  const ctx=fixture(op=>op==='class:read'?{students:[],status:[]}:[{student:'a',status:'MAKEUP',makeup_attendance_id:'1'}])
  await assert.rejects(makeup(ctx,r,s,t,''),/重复/)
  assert.ok(!ctx.calls.some(([op])=>op==='attendance:makeup'))
  assert.ok(await confirmedMakeup(ctx,r,t))
})
test('跟进记录按档案编号隔离，不接受外部图片网址，重查可确认照片内容',async()=>{
  const ctx=fixture(null)
  const photo='data:image/png;base64,AAAA'
  await addFollow(ctx,'8','PARENT','WECHAT',' 记录 ',photo)
  const body=ctx.calls[0][2]
  assert.equal(body.content,'记录')
  assert.deepEqual((await follows(fixture([body]),8))[0].images,[photo])
  await assert.rejects(follows(fixture([body]),9))
  await assert.rejects(addFollow(ctx,8,'PARENT','WECHAT','记录','https://example.invalid/file'))
})
test('学情摘要按学生或班级分别查询，限定最近三场',async()=>{
  const ctx=fixture(null)
  await analyses(ctx,'demo')
  await analyses(ctx,null,'5')
  assert.deepEqual(ctx.calls.map(c=>c[2]),[{student:'demo',exam_limit:3},{class_ids:[5],exam_limit:3}])
})
