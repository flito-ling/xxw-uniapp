// 使用本地构建和测试数据，所有 HTTP 连接由 Playwright 拦截。
const {chromium}=require('playwright')
const path=require('node:path')
const assert=require('node:assert/strict')
const portal=process.env.TEST_PORTAL==='true'
const origin='https://phase2.invalid',root=path.resolve(portal?'dist/portal/h5':'dist/build/h5')
async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  const page=await browser.newPage({viewport:{width:375,height:812},hasTouch:true})
  page.setDefaultTimeout(4500)
  const errors=[],records=[]
  page.on('pageerror',e=>errors.push(e.message))
  let role='ROLE_STUDENT',note={question_id:7,expected_version:0,text:'',strokes:[]}
  let kind,submitted=false,saved={},published=false,madeUp=false
  const original={id:20,version:1,class_id:1,class_course_id:2,attendance_date:'2025-01-01'}
  const target={...original,id:21,class_id:2,class_course_id:3,absent_count:1,leave_count:0}
  const student={id:6,real_name:'林同学',account:'s1',phone:'123'}
  const group={id:1,class_name:'甲班'}
  let feedback={title:'数学周考',receipts:[]}
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname
    if(url.origin===origin){
      const file=path.resolve(root,'.'+(p==='/'?'/index.html':p))
      return file.startsWith(root+path.sep)?route.fulfill({path:file}):route.abort()
    }
    const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,DELETE'}
    if(req.method()==='OPTIONS')return route.fulfill({headers,status:204})
    const ok=data=>route.fulfill({headers,json:{code:200,data,permissions:[role]}})
    const body=req.postData()?req.postDataJSON():{}
    switch(p){
      case '/user/login':return route.fulfill({headers,json:{code:200,message:'fixture'}})
      case '/user/me':return ok({account:'demo',roles:[role]})
      case '/questions/getSubjectList':return ok({1:'数学'})
      case '/questions/getGradeList':return ok({2:'三年级'})
      case '/questions/getKnowledgePointJson/1/2':return ok([{id:6,name:'乘法'}])
      case '/questions/getKnowledgePointList':return ok({6:'乘法'})
      case '/questions/findQuestionById':return ok([{id:7,subject_id:1,title:'乘法练习',knowledge_point_id:6}])
      case '/collections/getCollectionList/demo':return ok([])
      case '/incorrectQuestion/getIncorrectQuestionByStudent/demo':return ok([{question_id:7}])
      case '/incorrectQuestion/note':
        if(req.method()==='PUT')note={...body,expected_version:1}
        return ok(note)
      case '/incorrectQuestion/review':
      case '/learning/selfExercise':
        kind=p.includes('review')?'REVIEW':'SELF_EXERCISE';submitted=false;saved={}
        return ok({exam_id:8,exam_history_id:10})
      case '/exam/getExamList/student/demo':return ok(kind?[{id:8,exam_type:kind,status:kind==='REVIEW'?'FINISHED':'ONGOING',name:'口算'}]:[])
      case '/exam/hasParticipatedExam/demo':return ok(submitted?[8]:[])
      case '/exam/getExamHistoryByStudent/demo':return ok([{id:10,exam_id:8,answer_mode:'ONLINE',student:'demo',submit_time:submitted?'ok':null}])
      case '/exam/v2/histories/10/answers':return ok({submitted,results_visible:submitted,items:[{question_id:7,answers:saved,row_version:0}]})
      case '/exam/v2/histories/10/paper':return ok({sections:[{items:[{question_id:7,question_revision_id:8}]}],question_contents:{7:{body:{root:{part_id:'x',blocks:[],response:{kind:'boolean'}}}}}})
      case '/exam/v2/histories/10/answers/7':saved=body.answers;return ok({row_version:1})
      case '/exam/submitExam':submitted=true;return ok(null)
      case '/analysis/teacher/classes':
      case '/analysis/teacher/students':return ok({summary:{exam_count:2,score_rate:0.8,absent_count:0}})
      case '/class/getClassList':return ok([group,{id:2,class_name:'乙班'}])
      case '/class/getTeacherList/1':
      case '/class/getTeacherList/2':return ok([{account:'demo'}])
      case '/class/getStudentList/1':
      case '/class/getStudentList/2':return ok({students:[student],status:['ENROLLED']})
      case '/user/getStudent':return ok([student])
      case '/user/getStudentFollowUpRecord/6':return ok(records)
      case '/user/uploadStudentFollowUpRecord':records.push({...body,id:1});return route.abort()
      case '/attendance/getAbsentRecord/s1':return ok(madeUp?[]:[{student:'s1',status:'ABSENT',attendance_id:20,version:0}])
      case '/attendance/getAttendanceInfo':return ok(body.id?[original]:[{...target,attendance_date:body.attendance_date}, {...target,id:25,attendance_date:'2001-01-01'}])
      case '/attendance/getAttendanceRecordInfo/21':return ok(role==='ROLE_ADMINISTRATOR'?[{student:'s1',status:'ABSENT'},{student:'excluded',status:'ABSENT',statistics_eligible:0}]:madeUp?[{student:'s1',status:'MAKEUP',makeup_attendance_id:20}]:[])
      case '/attendance/crossClassMakeup':madeUp=true;return route.abort()
      case '/exam/getExamList/staff/demo':return ok([{id:22,name:'周测作业',created_by:'demo',exam_type:'CLASSROOM_PRACTICE',status:published?'PUBLISHED':'DRAFT',start_time:'2030-01-01 09:00:00',duration:30},
        ...(portal?[{id:23,name:'数学周考',created_by:'demo',exam_type:'FORMAL_EXAM',purpose:'TEACHING',status:'FINISHED'}]:[])])
      case '/family-school/feedback/10':return ok(feedback)
      case '/family-school/publish':
        assert.equal(body.history,10)
        feedback={...feedback,id:'abc',body:body.body,receipts:[{action:'REQUEST_CONTACT'}]}
        return route.abort()
      case '/family-school/feedback/abc':
        assert.equal(req.method(),'DELETE')
        feedback.withdrawn='now'
        return ok(null)
      case '/family-school/invite':
        assert.equal(body.student_id,6)
        return ok({code:'A'.repeat(24)})
      case '/exam/publishExam':published=true;return route.abort()
      case '/exam/22/unsubmitted-students':return ok([student])
      case '/exam/23/unsubmitted-students':return ok([])
      case '/exam/getExamHistoryByStaff/demo':return ok([{id:9,exam_id:22,student:'s2',submit_time:'ok',is_marked:1,total_score:99},
        {id:10,exam_id:23,student:'s1',submit_time:'ok',is_marked:1,total_score:85}])
      case '/user/getStaffList':return ok([{account:'t1',real_name:'周老师'}])
      default:if(req.resourceType()!=='image')errors.push(p);return route.abort()
    }
  })
  const text=t=>page.getByText(t,{exact:true}).last()
  const tap=t=>text(t).click()
  const go=async feature=>{
    await page.goto(origin+'/#/pages/work/work?role='+role+'&feature='+feature)
    await page.reload()
  }
  const pick=async label=>{await tap(label);await tap('完成')}
  const answer=async()=>{
    await tap('正确');await tap('提交练习');await tap('确定')
    await text('已交卷').waitFor()
    assert.equal(saved.x.value,true)
  }
  try{
    await page.goto(origin+'/#/pages/login/login')
    await page.locator('input').first().fill('demo')
    await page.locator('input').last().fill('fixture')
    await page.locator('uni-button.action').click()
    await text('进入学生工作台').waitFor()
    await go('mistakes')
    await tap('写笔记');await tap('编辑文字')
    await page.locator('textarea').fill('检查单位')
    await tap('保存文字');await text('检查单位').waitFor()
    await tap('选入重做');await tap('重做选中题目（1）')
    await answer()
    await go('practice');await tap('新建自主练习')
    await pick('选择知识点 ▾');await tap('生成练习')
    await answer()
    await go('analysis');await text('综合得分率　80.0%').waitFor()
    role='ROLE_TEACHER'
    await go('classes');await tap('查看资料');await tap('跟进记录')
    await page.locator('textarea').fill('已沟通')
    const chooser=page.waitForEvent('filechooser')
    await tap('拍照或选图')
    await (await chooser).setFiles({name:'photo.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')})
    await text('更换照片').waitFor()
    await tap('保存记录');await text('已核对保存的记录').waitFor()
    assert.equal(records.length,1)
    assert.match(records[0].images[0],/^data:image\/png;base64,/)
    await tap('补课签到');await pick('选择原考勤单 ▾');await pick('选择其他班级的考勤单 ▾')
    await tap('确认补课签到');await tap('确定');await text('已核对补课签到').waitFor()
    await go('teaching');await tap('发布作业');await pick('选择班级 ▾')
    await tap('确认发布');await tap('确定');await text('周测作业 已发布').waitFor()
    await page.getByText('查看提交与成绩',{exact:true}).first().click();await text('99 分').waitFor()
    if(portal){
      await tap('查看提交与成绩');await tap('考后反馈')
      await page.locator('textarea').fill('复习错题')
      await tap('预览并发布');await tap('确定')
      await page.getByText(/家长 1.*希望沟通/).waitFor()
      assert.equal(feedback.body,'复习错题')
      await tap('撤回反馈');await tap('确定');await text('已撤回').waitFor()
    }
    role='ROLE_ADMINISTRATOR'
    if(portal){
      await go('classes');await tap('查看资料');await tap('签发家长邀请码')
      await tap('取消');await tap('签发家长邀请码')
      await tap('确认签发');await text('A'.repeat(24)).waitFor()
      console.log('第三阶段教师反馈、回执、撤回和管理员签发邀请码通过')
    }
    await go('overview');await tap('缺勤与请假名单')
    await text('林同学　缺勤').waitFor()
    assert.equal(await page.getByText(/excluded/).count(),0)
    assert.equal(await page.getByText(/已登记 1 节/).count(),1)
    await go('staff');await text('周老师').waitFor()
    assert.deepEqual(errors,[])
    console.log('第二阶段 H5 学生复习、作业发布、学情、跟进、补课回读、教务查询通过')
  }catch(e){
    console.log(errors,(await page.locator('body').innerText()).slice(-500))
    throw e
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
