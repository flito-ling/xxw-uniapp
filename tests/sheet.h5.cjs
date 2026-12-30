// 使用本地构建与合成卡页。外部请求全部拦截，不连接真实账号、识别服务或相机。
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const root=path.resolve('dist/build/h5'),origin='https://sheet.invalid'
async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  const page=await browser.newPage({viewport:{width:375,height:812},hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(5000)
  const png=Buffer.from(await page.evaluate(()=>{
    const canvas=document.createElement('canvas')
    canvas.width=680;canvas.height=290
    const c=canvas.getContext('2d')
    c.fillStyle='#f4f5f7';c.fillRect(0,0,680,290)
    c.fillStyle='#253a51';c.font='26px sans-serif'
    c.fillText('数学答题卡    ·    隔离样张    ·    第 1 页',40,60)
    c.fillText('1.      ○ A       ● B       ○ C       ○ D',40,125)
    c.strokeRect(40,155,600,100);c.fillText('2.     3x + 6 = 12，解得 x = 2',64,215)
    return canvas.toDataURL().split(',')[1]
  }),'base64')
  const task_id='9007199254740993',card_id='101'
  let enabled=false,assigned=false,created=false,uploads=0,reviewed=false,applied=0,polled=false,previewed=0,createToken
  const c={question_id:7,part_id:'root',kind:'single_choice',bubbles:[],options:['oa','ob','oc','od'],label:'第一题',detection:'DETECTED'}
  const scan='/answer-sheets/scans/'+task_id,base='/answer-sheets/exams/1'
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname
    if(url.origin===origin){
      const file=path.resolve(root,'.'+(p==='/'?'/index.html':p))
      if(!file.startsWith(root+path.sep))return route.abort()
      return route.fulfill({path:file})
    }
    const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT'}
    if(req.method()==='OPTIONS')return route.fulfill({headers,status:204})
    const ok=data=>route.fulfill({headers,json:{code:200,data,permissions:['ROLE_STUDENT']}})
    if(p==='/user/login')return route.fulfill({headers,json:{code:200,message:'fixture'}})
    if(p==='/user/me')return ok({account:'demo',roles:['ROLE_STUDENT'],real_name:'测试'})
    if(p==='/exam/getExamList/student/demo')return ok([{id:1,name:'数学单元测验',exam_type:'FORMAL_EXAM',status:'FINISHED',
      answer_modes:'CARD',start_time:'2025-01-01 09:00:00',submitted_modes:applied?'CARD':''}])
    if(p==='/exam/hasParticipatedExam/demo')return ok(applied?[1]:[])
    if(p===base+'/config')return ok({enabled,recovery_deadline_at:'2099-12-31T18:00:00+08:00'})
    if(p===base+'/cards')return ok(assigned?[{card_id,student:'demo',page_count:1}]:[{card_id:'90',student:'someone',page_count:1}])
    if(p===base+'/scans' && req.method()==='GET')return ok(created?[{task_id,uploader:'demo',status:'REVIEW',created_at:'2026-12-20 12:00'}]:[])
    if(p===base+'/scans'){
      assert.ok(!created)
      createToken=req.headers()['idempotency-key']
      assert.ok(createToken)
      created=true
      return ok({task_id,status:'REVIEW'})
    }
    if(p===scan+'/files'){
      assert.match(req.headers()['content-type'],/multipart/)
      assert.equal(url.searchParams.get('compact'),'true')
      uploads++
      if(uploads===1)return route.abort()
      return ok({accepted:true})
    }
    if(p===scan){
      const pending=uploads<2 || !polled
      if(uploads===2)polled=true
      return ok({task_id,status:'REVIEW',can_manage_task:true,jobs:uploads<2?[]:[{job_id:'10',status:pending?'QUEUED':'SUCCEEDED'}],
        pages:pending?[]:[{page_id:'5',card_id,page_no:1,student:'demo',status:reviewed?'REVIEWED':'DETECTED',row_version:2,
          candidates:[{...c,answer:{kind:c.kind,option_ids:reviewed?['ob']:['oa']},confirmed:reviewed},
            {question_id:8,part_id:'a',segment:1,kind:'text',label:'第二题',confirmed:reviewed}]}]})
    }
    if(p==='/answer-sheets/pages/5/image')return route.fulfill({headers,contentType:'image/png',body:png})
    if(p==='/answer-sheets/pages/5/review'){
      assert.equal(req.method(),'PUT')
      assert.deepEqual(req.postDataJSON(),{expected_version:2,answers:{'7:root':{answer:{kind:c.kind,option_ids:['ob']}},'8:a:1':{}}})
      reviewed=true
      return ok({})
    }
    const body={selected_parts:['7:root','8:a'],submit:true}
    if(p===scan+'/cards/101/merge-preview'){
      assert.ok(reviewed)
      assert.deepEqual(req.postDataJSON(),body)
      previewed++
      return ok({confirmation_hash:'checked',requires_teacher_confirmation:false,
        changes:[{part:'7:root',after:{kind:c.kind,option_ids:['ob']}},{part:'8:a',after:{kind:'text'}}]})
    }
    if(p===scan+'/cards/101/apply'){
      assert.ok(previewed)
      assert.ok(req.headers()['idempotency-key'] && req.headers()['idempotency-key']!==createToken)
      assert.deepEqual(req.postDataJSON(),{...body,confirmation_hash:'checked'})
      applied++
      return route.abort()
    }
    if(p==='/analysis/teacher/students'){
      const filter=req.postDataJSON()
      assert.equal(filter.student,'demo')
      const exams=[{exam_id:2,name:'月考',time:'2026-12-01',absent:true,score:0},{exam_id:1,name:'数学单元测验',time:'2026-12-20',
        exam_history_id:12,absent:false,score:85,max_score:100,score_rate:.85}]
      const one=filter.exam_limit===1
      return ok({student:{account:'demo'},summary:{exam_count:one?1:2,absent_count:one?0:1,score_rate:.85,highest_score_rate:.85},
        latest_exam:exams[1],exams:one?exams.slice(1):exams,attendance_counts:{PRESENT:15,LEAVE:2,LATE:1,ABSENT:1,MAKEUP:1},
        knowledge_points:[{knowledge_point_id:1,name:'一次函数',exam_count:1,answer_count:6,error_count:4,weak:true,score_rate:.45},
          {knowledge_point_id:2,name:'方程与不等式',exam_count:1,answer_count:2,error_count:0,insufficient_sample:true,score_rate:1},
          {knowledge_point_id:3,name:'未直接考查',direct:false}],mistake_ids:{1:[7]}})
    }
    if(p==='/collections/getCollectionList/demo')return ok([])
    if(p==='/incorrectQuestion/getIncorrectQuestionByStudent/demo')return ok([{question_id:7},{question_id:8}])
    if(p==='/questions/findQuestionById')return ok([{id:7,title:'函数图像交点'},{id:8,title:'无关题目'}])
    if(p==='/exam/getExamHistoryByStudent/demo')return ok(['ONLINE','CARD'].map((answer_mode,i)=>({student:'demo',exam_id:1,answer_mode,
      submit_time:'2026-12-20',id:i+11,total_score:i?85:78,is_marked:1})))
    if(/^\/exam\/v2\/histories\/1[12]\/answers$/.test(p))return ok({submitted:true,results_visible:true,items:[]})
    if(/^\/exam\/v2\/histories\/1[12]\/paper$/.test(p))return ok({sections:[{title:'判断题',items:[{question_id:7,question_revision_id:10}]}],
      question_contents:{7:{body:{root:{part_id:'root',blocks:[],response:{kind:'boolean'}}}}}})
    return route.abort()
  })
  const text=t=>page.getByText(t,{exact:true}).last(),tap=t=>text(t).click(),see=t=>text(t).waitFor()
  const go=async feature=>{await page.goto(origin+'/#/pages/work/work?role=ROLE_STUDENT&feature='+feature);await page.reload()}
  const shot=async name=>{
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.evaluate(()=>window.scrollTo(0,0))
    await page.screenshot({path:'dist/'+name+'.png',fullPage:true})
  }
  try{
    await page.goto(origin+'/#/pages/login/login')
    await page.locator('input').first().fill('demo')
    await page.locator('input').last().fill('fixture')
    await page.locator('uni-button.action').click()
    await see('进入学生工作台')
    await go('exams')
    await tap('答题卡回收')
    await see('老师尚未开启答题卡回收')
    enabled=true;await tap('刷新状态');await see('暂未分配本人答题卡，请联系老师')
    assert.equal(created,false)
    assigned=true;await tap('刷新状态')
    const chooser=page.waitForEvent('filechooser')
    await tap('拍照或选择答题卡')
    await (await chooser).setFiles({name:'card.png',mimeType:'image/png',buffer:png})
    await see('上传本页识别')
    await shot('card-upload')
    await tap('上传本页识别');await page.getByText(/提交结果未知/).waitFor()
    await tap('上传本页识别');await see('正在识别，请稍后刷新')
    assert.equal(applied,0)
    await tap('刷新识别进度');await tap('核对本页');await tap('B')
    await shot('card-review')
    await tap('确认本页识别结果')
    await tap('预览交卷内容')
    await see('确认答题卡交卷')
    await shot('card-preview')
    await tap('确认答题卡交卷');await tap('取消')
    assert.equal(applied,0)
    await tap('确认答题卡交卷');await tap('确定');await see('已核对答题卡交卷成功')
    assert.equal(applied,1)
    await go('analysis')
    await see('需补漏');await see('样本不足');await see('缺考');await see('到课率 85.0%')
    assert.equal(await text('未直接考查').count(),0)
    await shot('personal-analysis')
    await page.setViewportSize({width:320,height:667})
    await shot('personal-small')
    await tap('复习错题（1）');await see('函数图像交点')
    assert.equal(await text('无关题目').count(),0)
    await tap('最近一场');await see('考试 1 场　缺考 0 次')
    await tap('全部考试');await see('缺考')
    await tap('查看答卷');await see('总分 85')
    await tap('线上答卷 · 2026-12-20');await see('总分 78')
    assert.deepEqual(errors,[])
    console.log('隔离答题卡上传、识别、核对、合并、断网回读、个人学情和分方式查卷通过')
  }catch(e){
    console.log(errors,(await page.locator('body').innerText()).slice(-500))
    throw e
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
