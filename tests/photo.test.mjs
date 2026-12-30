import {test} from 'node:test'
import assert from 'node:assert/strict'
import {canPhoto,sendPhotos} from '../src/api/photo.js'
import {inkSvg} from '../src/utils/ink.js'
import {makeupChoices} from '../src/api/teaching.js'

const exam={id:'2',exam_type:'FORMAL_EXAM',answer_modes:'ONLINE,PHOTO',status:'ONGOING'}
const ok={can:()=>true}
test('考试与课堂作业只开放当期可交的照片入口',()=>{
  assert.ok(canPhoto(ok,exam))
  assert.ok(canPhoto(ok,{...exam,exam_type:'CLASSROOM_PRACTICE',submitted_modes:'ONLINE'}))
  for(const data of [{answer_modes:'CARD'},{previous_enrollment:true},{submitted_modes:'ONLINE,PHOTO'},
    {status:'FINISHED'},{status:'PUBLISHED'},{exam_type:'REVIEW'}]){
    assert.equal(canPhoto(ok,{...exam,...data}),false)
  }
  for(const denied of ['exam:photo','question:asset','exam:collect','exam:answers']){
    assert.equal(canPhoto({can:key=>key!==denied},exam),false)
  }
})
test('第二页上传失败不交卷，重试按调整后的顺序提交并复用同一历史的第一页',async()=>{
  let fail=true
  const uploads=[],writes=[]
  const ctx={...ok,call:async(op,path,data,method,file,upload)=>{
    if(op==='exam:collect')return {history_id:'17',row_version:2}
    if(op==='question:asset'){
      uploads.push(upload)
      if(fail && upload==='b')throw Error('网络中断')
      return {asset_id:upload}
    }
    writes.push([path,data,method])
  }}
  const pages=['a','b'].map(path=>({path,size:1024}))
  const submit=()=>sendPhotos(ctx,exam,pages,()=>{},()=>true)
  await assert.rejects(submit(),/网络中断/)
  assert.equal(writes.length,0)
  fail=false;pages.reverse()
  await submit()
  assert.deepEqual(uploads,['a','b','b'])
  assert.deepEqual(writes,[['/exam/v2/histories/17/paper-images',{expected_version:2,asset_ids:['b','a']},'PUT']])
})
test('照片过大、身份变化和版本异常均不发交卷请求',async()=>{
  let stage=0
  const ctx={...ok,call:async op=>{
    if(op==='exam:collect')return {history_id:3,row_version:stage===2?null:0}
    assert.equal(op,'question:asset')
    stage=1
    return {asset_id:'page'}
  }}
  const send=size=>sendPhotos(ctx,exam,[{path:'x',size}],()=>{},()=>stage!==1)
  await assert.rejects(send(10485761),/10 MB/)
  await assert.rejects(send(23),/身份/)
  stage=2
  await assert.rejects(send(23),/版本/)
})
test('图片批注按原图比例换算，转义文本，拒绝非法颜色及越界坐标',()=>{
  const line={tool:'pen',width:.002,color:'#aa0000',points:[[0,.2],[1,.8]]}
  const svg=inkSvg([line,{...line,tool:'text',font_size:18,text:'<内容>&'}],2)
  assert.match(svg,/0,400 1000,1600/)
  assert.match(svg,/&lt;内容&gt;&amp;/)
  assert.throws(()=>inkSvg([{...line,color:'url(x)'}],1))
  assert.throws(()=>inkSvg([{...line,points:[[0,2]]}],1))
})
test('跨班补课只接受选中日期的目标课节',async()=>{
  const source={id:'4',class_id:'1',attendance_date:'2026-01-01'}
  const target={id:'5',class_id:'2',attendance_date:'2026-01-03'}
  const ctx={call:async(op,path,q)=>q.id?[source]:[target,{...target,id:'6',attendance_date:'2026-01-04'}]}
  const choices=await makeupChoices(ctx,{attendance_id:'4'},'2026-01-03')
  assert.deepEqual(choices.targets,[target])
})
