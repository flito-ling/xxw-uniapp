import test from 'node:test'
import assert from 'node:assert/strict'
import { complete, deadline, canStart, start, submit, save, writer, histories, questions, selectHistory,
  remember, recover, clearDraft } from '../src/api/attempt.js'
import { absences } from '../src/api/attendance.js'
import { renderBlocks, assetIds } from '../src/utils/blocks.js'
import { session, saveSession } from '../src/utils/session.js'
import { switchRole, getMe } from '../src/api/user.js'

const exam = { id:'32', exam_type:'FORMAL_EXAM', status:'ONGOING', answer_modes:'CARD,ONLINE' }

test('离线草稿按登录、答卷、题号与题目版本隔离，交卷后清理', () => {
  const owner = {account:'demo'}
  const item = {question_id:'1',question_revision_id:'3',dirty:true,values:{a:{value:false}},version:2}
  remember(owner,'7',item)
  assert.equal(recover(owner,'7',item).values.a.value,false)
  assert.equal(recover({...owner},'7',item),undefined)
  assert.equal(recover(owner,'8',item),undefined)
  assert.equal(recover(owner,'7',{...item,question_revision_id:'4'}),undefined)
  clearDraft(owner,'7')
  assert.equal(recover(owner,'7',item),undefined)
})

test('线上考试按场次、就学周期和已交方式限制入口，作业独立判断', async () => {
  assert.ok(canStart(exam))
  for (const row of [{status:'PUBLISHED'},{status:'FINISHED'},{answer_modes:'PHOTO,CARD'},
    {submitted_modes:'ONLINE'},{previous_enrollment:true},{exam_type:'REVIEW'}]) {
    await assert.rejects(start({}, {...exam,...row}),/不允许/)
  }
  const time = {exam_ends_at:'2026-12-01T12:00:00+08:00',server_now:'2026-12-01T11:59:59+08:00'}
  assert.equal(deadline(exam,time,123),1123)
  assert.throws(() => deadline(exam,{},0),/校准/)
  assert.equal(deadline({...exam,exam_type:'CLASSROOM_PRACTICE'},time,123),Infinity)
  assert.equal(deadline(exam,{submitted:true},123),Infinity)
  assert.equal(deadline({exam_type:'CLASSROOM_PRACTICE',start_time:'2026-12-01 11:30:00',duration:30},{},0),Date.parse(time.exam_ends_at))
})

test('混合作答场次区分线上续答和已选用成绩，不能用答题卡历史续答', () => {
  const card = {id:'3',answer_mode:'CARD',submit_time:'2026-12-29'}
  const online = {id:'4',answer_mode:'ONLINE'}
  assert.equal(selectHistory([card,online],null,true),card)
  assert.equal(selectHistory([card,online],null,false),online)
  assert.equal(selectHistory([card],null,false),undefined)
  assert.throws(()=>selectHistory([online,online],null,false),/唯一/)
})

test('开考与交卷仅提交对应整数编号，整题保存使用原始版本、保留大整数', async () => {
  const calls = []
  const ctx = { call:async (...args) => { calls.push(args); return calls.length === 1 ? 11 : {row_version:2} } }
  const id = await start(ctx,exam)
  const item = {question_id:'91',question_revision_id:'9123456789012345678'}
  assert.equal(await save(ctx,id,item,1,{}),2)
  await submit(ctx,id)
  assert.deepEqual(calls,[
    ['exam:take','/exam/startExam',{exam_id:32}],
    ['exam:take','/exam/v2/histories/11/answers/91',{revision_id:item.question_revision_id,expected_version:1,answers:{}},'PUT'],
    ['exam:take','/exam/submitExam',{id:11}]
  ])
})

test('同题连续编辑串行保存，交卷等待最后一次输入，冲突不自动覆盖',async () => {
  const row = {dirty:true,values:{a:1},version:0}
  let release
  const gate = new Promise(resolve => { release = resolve })
  const seen = []
  const flush = writer(async (r,v) => { seen.push([r.version,v.a]); await gate; return r.version+1 })
  const first = flush(row)
  await Promise.resolve()
  row.values = {a:2}
  assert.equal(first,flush(row))
  release()
  await first
  assert.deepEqual(seen,[[0,1],[1,2]])
  assert.equal(row.dirty,false)
  row.dirty = true
  await assert.rejects(writer(async () => { throw new Error('冲突') })(row),/冲突/)
  assert.equal(row.dirty,true)
  assert.equal(row.version,2)
})

test('复合题、判断错、填空缺项、手写和选项计数', () => {
  const root = {children:['text','boolean','blanks','single_choice','multiple_choice'].map(kind=>({response:{kind}}))}
  const doc = {sections:[{items:[{question_id:'9'}]}],question_contents:{9:{body:{root}}}}
  assert.equal(questions(doc)[0].parts.length,6)
  assert.ok(complete({kind:'boolean'},{value:false}))
  assert.ok(complete({kind:'text'},{asset_ids:['a']}))
  assert.ok(!complete({kind:'blanks',blanks:[{blank_id:'a'},{blank_id:'b'}]},{values:{a:'1'}}))
  assert.ok(!complete({kind:'multiple_choice'},{option_ids:[]}))
  root.children.push({response:{kind:'unknown'}})
  assert.throws(()=>questions(doc),/题型/)
})

test('公式与表格使用固定标记，文本不能引入标签，图片按资产号去重', () => {
  const blocks = [{type:'table',rows:[{cells:[{blocks:[{type:'paragraph',inlines:[
    {type:'text',text:'<script>'},{type:'math',latex:'x^2'}]}]}]}]}, {type:'image',asset_id:'aa'}]
  const html = renderBlocks(blocks,{aa:'data:image/png;base64,A'})
  assert.match(html,/&lt;script&gt;/)
  assert.match(html,/katex/)
  assert.match(html,/<table/)
  assert.deepEqual(assetIds([blocks,blocks]),['aa'])
})

test('缺勤限本人，保留补课关联，历史按本人及场次过滤',async () => {
  const ctx = {account:'a/b',call:async (op,url) => {
    assert.ok(url.endsWith('/a%2Fb'))
    return [{student:'a/b',status:'LEAVE',makeup_attendance_id:'22',exam_id:'32'}]
  }}
  assert.equal((await absences(ctx))[0].makeup_attendance_id,'22')
  assert.equal((await histories(ctx,exam)).length,1)
  ctx.call = async () => [{student:'other',status:'ABSENT',exam_id:'32'}]
  await assert.rejects(absences(ctx),/账号/)
  assert.deepEqual(await histories(ctx,exam),[])
})

test('切换身份须经本人 me 确认，失败不改变当前身份，新登录不继承旧身份',async () => {
  process.env.VITE_API_BASE_URL = '/api'
  const headers = []
  let stored
  const teacher = 'ROLE_TEACHER'
  globalThis.uni = {getStorageSync:()=>stored,setStorageSync:(_,v)=>{stored=v},request(o){
    headers.push(o.header)
    o.success({statusCode:200,data:JSON.stringify({code:200,data:{account:'demo',roles:[teacher]},permissions:[teacher]})})
  }}
  saveSession('demo','fixture')
  const original = session()
  await assert.rejects(switchRole(original,'ROLE_ROOT'))
  assert.equal(session(),original)
  await switchRole(original,teacher)
  assert.notEqual(session(),original)
  await getMe()
  await getMe('another')
  assert.deepEqual(headers.map(h => h['X-Active-Role']),['ROLE_ROOT',teacher,teacher,undefined])
})
