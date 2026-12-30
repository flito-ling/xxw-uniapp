import {test} from 'node:test'
import assert from 'node:assert/strict'
import {canCollect,groupCopies,lockReason,canSelect,selectCopy,buildMarking,validField,
  gradeBody,verified,readCopy,sendGrade,findCopy} from '../src/api/grading.js'

const exam={id:'1',exam_type:'FORMAL_EXAM',purpose:'TEACHING',status:'FINISHED',can_collect:true}
const ctx={role:'ROLE_TEACHER',can:()=>true}
const online={student:'a',answer_mode:'ONLINE',history_id:'10',selected_flag:1,submit_time:'2026-01-02',row_version:1,exam_ended:true}
const card={...online,answer_mode:'CARD',history_id:'11',selected_flag:null}
const doc={sections:[{items:[{question_id:'7',unit_scores:{a:6,b:4},blank_scores:{b:{x:2,y:2}}}]}],
  question_contents:{7:{body:{root:{children:[{part_id:'a',response:{kind:'text'}},
    {part_id:'b',response:{kind:'blanks',blanks:[{blank_id:'x'},{blank_id:'y'}]}}]}}}}}
const snapshot={submitted:true,row_version:1,results_visible:true,items:[{question_id:'7',
  grading:{b:{status:'MARKED',score:4,blank_scores:{x:2,y:2}}}}]}

test('收卷按学生计数，不把备选卷或未交占位行算成另一名学生',()=>{
  const groups=groupCopies([online,card,{student:'b',history_id:'3',submit_time:null}])
  assert.equal(groups.length,2)
  assert.equal(groups[0].current,online)
  assert.equal(groups[1].copies.length,0)
  assert.equal(findCopy({groups},'11').copy,card)
  assert.throws(()=>findCopy({groups},'3'))
  assert.throws(()=>groupCopies([online,online]))
  assert.throws(()=>groupCopies([online,{...card,selected_flag:1}]))
})
test('场次、角色、分配、收卷权限与终态分别限制教师查看或写入',()=>{
  assert.ok(canCollect(ctx,exam))
  for(const patch of [{can_collect:false},{purpose:'ADMISSION'},{status:'DRAFT'},{exam_type:'REVIEW'}])
    assert.ok(!canCollect(ctx,{...exam,...patch}))
  for(const patch of [{role:'ROLE_STUDENT'},{can:op=>op!=='exam:collect'}])assert.ok(!canCollect({...ctx,...patch},exam))
  for(const patch of [{exam_ended:false},{is_marked:1},{grading_mode:'ASSIGNED'},{submit_time:null},{selected_flag:null}])
    assert.ok(lockReason(ctx,exam,{...online,...patch}))
  assert.ok(lockReason({...ctx,can:op=>op!=='exam:grade'},exam,online))
  assert.equal(lockReason(ctx,exam,online),'')
})
test('选卷绑定原计分卷和同一学生，不能从另一学生的名单传编号',async()=>{
  const [g]=groupCopies([online,card])
  assert.equal(canSelect(ctx,exam,g,{...card,student:'x'}),false)
  assert.equal(canSelect(ctx,exam,g,online),false)
  assert.deepEqual(await selectCopy({...ctx,call:(...args)=>args},exam,g,card),
    ['exam:collect','/exam/v2/1/collection',{history_id:11,previous_id:10}])
})
test('分数按半分校验，空白、负数、异常小数和超上限不记零分',()=>{
  for(const value of ['',' ','-1','2.2','5.5','1e0','NaN'])assert.equal(validField({value,max:5}),false)
  for(const value of ['0','0.5','4.5','5'])assert.ok(validField({value,max:5}))
  const model=buildMarking(doc,snapshot,false)
  assert.throws(()=>gradeBody(model,true))
  assert.throws(()=>gradeBody(model,false))
})
test('在线保留自动分，只发本次修改的小问，回读必须匹配新版本和评语',async()=>{
  const model=buildMarking(doc,snapshot,false)
  const p=model.items[0].parts[1]
  p.fields[0].value='5.5'
  p.feedback='注意单位'
  const body=gradeBody(model,true)
  assert.deepEqual(body,{expected_version:1,questions:{7:{a:{score:5.5,feedback:'注意单位'}}},finalize:true})
  const args=await sendGrade({...ctx,call:(...args)=>args},online,body,'same')
  assert.equal(args[6],'same')
  assert.equal(args[1],'/exam/v2/histories/10/grading')
  const done={...online,is_marked:1,total_score:9.5}
  assert.equal(verified(done,model,body),false)
  model.version=2
  assert.ok(verified(done,model,body))
  assert.equal(verified({...done,total_score:8},model,body),false)
  assert.equal(verified({...done,selected_flag:null},model,body),false)
  p.feedback=''
  assert.equal(verified(done,model,body),false)
  assert.throws(()=>sendGrade(ctx,card,body,'k'))
})
test('整卷照片暂存允许部分空未评，最终评分完整保留批注并按空合计',()=>{
  const ink={p:[{color:'#aa0000'}]}
  const model=buildMarking(doc,{...snapshot,paper_annotations:ink,paper_scores:{7:{a:{score:6}}}},true)
  const p=model.items[0].parts[2]
  p.fields[1].value='0'
  const draft=gradeBody(model,false)
  assert.deepEqual(draft.questions[7].b.blank_scores,{y:0})
  assert.equal(draft.paper_annotations,ink)
  assert.throws(()=>gradeBody(model,true))
  p.fields[0].value='1.5'
  const final=gradeBody(model,true)
  assert.equal(final.questions[7].b.score,1.5)
  assert.equal(final.questions[7].a.score,6)
  assert.equal(final.paper_annotations,ink)
})
test('答题卡无效填涂锁定零分，版本不匹配、作答方式不符禁止开卷',async()=>{
  const row={...snapshot.items[0],answer_meta:{a:{source:'SCAN',marking:'ZERO'}}}
  const model=buildMarking(doc,{...snapshot,items:[row]},false)
  assert.equal(gradeBody(model,true).questions[7].a.score,0)
  model.items[0].parts[1].fields[0].value='2'
  assert.throws(()=>gradeBody(model,true))
  const api={call:async(_,path)=>path.endsWith('/paper')?doc:snapshot}
  await assert.rejects(readCopy(api,card),/作答方式/)
  await assert.rejects(readCopy(api,{...online,row_version:2}),/版本/)
})

test('已批计分卷须主动重批，三种作答方式仍校验版本和分配',()=>{
  const api={...ctx,call:(...args)=>args}
  for(const answer_mode of ['ONLINE','CARD','PHOTO']){
    const copy={...online,is_marked:1,answer_mode}
    const body={expected_version:1,questions:{},finalize:true}
    assert.ok(lockReason(ctx,exam,copy))
    assert.equal(lockReason(ctx,exam,copy,true),'')
    assert.throws(()=>sendGrade(api,copy,body,'k'))
    body.regrade=true
    body.change_reason='步骤分'
    assert.equal(sendGrade(api,copy,body,'k')[2].change_reason,'步骤分')
    for(const patch of [{row_version:2},{grading_mode:'ASSIGNED'},{selected_flag:null},{exam_ended:false}])
      assert.throws(()=>sendGrade(api,{...copy,...patch},body,'k'))
  }
})
