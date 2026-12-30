const assert = require('node:assert/strict')

// 仅供 work.h5.cjs 的请求拦截器调用，所有状态按测试页面隔离。
function scenario(state, today) {
  const classes = [{ id:1, class_name:'星河班' },{ id:2, class_name:'周末进阶二班' }]
  const students = Array.from({length:14},(_,i)=>({
    account:'p'+(i+1), real_name:'模拟学员'+(i+1)
  }))
  const records = []
  const courses = ['创意绘画与色彩构成综合训练（春季强化课程）','水彩写生','视唱练耳','儿童合唱','书法练习']
  const lessons = courses.map((course_name,i)=>({
    id:9+i, day:today, class_id:i%2+1, class_name:classes[i%2].class_name,
    teacher_name:'模拟教师', course_name, school_id:3, grade_name:'四年级', ordinal:i+1,
    room_name:i?'音乐厅':null, start_time:(10+i)+':00:00', end_time:(10+i)+':45:00'
  }))
  return {
    'GET /course/workbench/timetable': (_,url)=>{
      const start=url.searchParams.get('start'),end=url.searchParams.get('end')
      assert.ok(start && end && start<=end)
      return {schools:[{id:3,name:'东校区'}],members:[...students,students[0]].map(s=>({...s,class_id:1})),
        lessons:lessons.filter(l=>l.day>=start && l.day<=end)}
    },
    'POST /attendance/getAttendanceInfo': body=>{
      assert.equal(body.attendance_date,today)
      return [0,1].map(i=>({id:13+i,class_course_id:9+i,class_id:i+1,attendance_date:today,
        present_count:10+i,leave_count:i,absent_count:1-i,late_count:1,makeup_count:0}))
    },
    'GET /attendance/getAttendanceRecordInfo/13': ()=>[
      {student:'p1',status:'ABSENT',statistics_eligible:true},
      {student:'p2',status:'PRESENT'},
      {student:'p3',status:'LEAVE',statistics_eligible:false}
    ],
    'GET /attendance/getAttendanceRecordInfo/14': ()=>[{student:'p15',status:'LEAVE'}],
    'GET /class/getClassList': ()=>classes,
    'GET /class/getTeacherList/1': ()=>[{account:'demo'}],
    'GET /class/getTeacherList/2': ()=>[{account:'staff'}],
    'GET /class/getStudentList/1': ()=>({students,status:state.incomplete?[]:students.map((_,i)=>i===2?'ABSENT':'ENROLLED')}),
    'GET /class/getStudentList/2': ()=>({students:[{account:'p15',real_name:'第二班学员'}],status:['ENROLLED']}),
    'POST /user/getStudent': body=>[{id:81,account:body.account,grade_id:4,from_school:'测试学校'}],
    'POST /analysis/teacher/classes': body=>{
      assert.equal(body.exam_limit,3)
      return {summary:{exam_count:3,score_rate:0.82,pass_rate:0.9}}
    },
    'POST /analysis/teacher/students': body=>{
      assert.deepEqual(body,{student:'p1',exam_limit:3})
      return {summary:{exam_count:2,score_rate:0.875,absent_count:1}}
    },
    'GET /user/getStudentFollowUpRecord/81': ()=>records,
    'POST /user/uploadStudentFollowUpRecord': body=>{
      assert.equal(body.student_id,81)
      assert.equal(body.content,'测试沟通记录')
      records.push({...body,id:98})
      state.writes++
    },
    'GET /exam/getExamList/staff/demo': ()=>[{id:7,exam_type:'CLASSROOM_PRACTICE',name:'测试作业',
      created_by:'demo',start_time:today+' 18:00:00',duration:20,purpose:'TEACHING',status:state.published?'PUBLISHED':'DRAFT'},
      {id:8,name:'期末测验',status:'FINISHED',exam_type:'FORMAL_EXAM',duration:45,start_time:today+' 08:00:00'}],
    'POST /exam/publishExam': body=>{
      assert.deepEqual(body,{exam_id:7,class_ids:[1],answer_modes:['ONLINE'],purpose:'TEACHING'})
      state.writes++
      state.published=true
    },
    'GET /exam/8/unsubmitted-students': ()=>[students[2]],
    'GET /exam/getExamHistoryByStaff/demo': ()=>[
      {id:1,exam_id:8,submit_time:today,student:'p1',is_marked:1,total_score:0},
      {id:2,exam_id:8,submit_time:today,student:'p2',is_marked:0,total_score:87},
      {id:3,exam_id:7,submit_time:today,student:'p4',is_marked:1,total_score:95}
    ],
    'GET /user/getStaffList': ()=>[{account:'staff',real_name:'模拟教师'},
      {account:'office',real_name:'教务办公室',email:'long-email-for-layout-01234567890123456789@example.invalid'}]
  }
}

module.exports = async args=>{
  const {page,identity,check}=args
  const {state,see,tap,shot,back,menu,search,text,finish}=await require('./work-fixture.cjs')(args,identity,scenario)
  const snap=name=>shot(identity.toLowerCase()+'-'+name)
  const absent=async label=>assert.equal(await text(label).count(),0,label+' 不应显示')
  await see('待考勤 3 节')
  await check('已登记数',page.locator('.summary-link').filter({hasText:'今日已登记 2 节'}))
  await absent('书法练习')
  await tap('展开全部 5 节')
  await see('书法练习')
  await snap('expanded')
  await tap('收起课程')
  await absent('儿童合唱')
  await menu('教务课表')
  await see('本周有课 1 天')
  await see('东校区 未分配教室')
  await see('四年级 · 14 人 · 第 1 次')
  await search('模拟学员14')
  await see('书法练习')
  await absent('儿童合唱')
  await snap('schedule')
  await back()
  await menu('考勤概览')
  await see('缺勤 1　请假 1')
  await see('出勤 21　迟到 2　补课 0')
  await tap('缺勤与请假名单')
  await see('模拟学员1　缺勤')
  await absent('模拟学员3　请假')
  await snap('attendance')
  await tap('缺勤与请假名单')
  await see('第二班学员　请假')
  await absent('模拟学员1　缺勤')
  await back()
  state.incomplete=true
  await menu('班级详情')
  await see('班级名单与状态不一致')
  await absent('模拟学员1')
  state.incomplete=false
  await tap('重新加载')
  await see('综合得分率　82.0%')
  await see('休学')
  await tap('下一页')
  await see('模拟学员14')
  await search('p1')
  await see('模拟学员1')
  await tap('查看资料')
  await tap('学情')
  await see('综合得分率　87.5%')
  await check('学情高亮',page.locator('.actions .active').filter({hasText:'学情'}))
  await tap('跟进记录')
  await see('暂无跟进记录')
  await absent('综合得分率　87.5%')
  await page.locator('textarea').fill('测试沟通记录')
  await tap('保存记录')
  await see('已核对保存的记录')
  await see('测试沟通记录')
  await page.waitForFunction(()=>document.querySelector('textarea')?.value==='',null,{timeout:2000})
  await snap('follow')
  await search('不存在的学生')
  await see('没有匹配的学生')
  await absent('测试沟通记录')
  await back()
  await menu('作业与考试')
  await tap('发布作业')
  await tap('选择班级 ▾')
  await tap('完成')
  await tap('确认发布')
  await tap('取消')
  assert.equal(state.writes,1)
  await tap('确认发布')
  await tap('确定')
  await see('测试作业 已发布')
  assert.equal(state.writes,2)
  await search('期末')
  await tap('查看提交与成绩')
  await absent('测试作业 已发布')
  await see('未交 1 人')
  await see('可见已交答卷 2 份')
  await see('0 分')
  await see('待批改或未公布')
  await absent('87 分')
  await absent('95 分')
  await snap('results')
  await back()
  await menu('教职工档案')
  await see('教务办公室')
  await search('office')
  await absent('模拟教师')
  await see('教务办公室')
  await search('不存在')
  await see('没有匹配的教职工')
  await back()
  await menu('个人中心')
  await see('星河班')
  await absent('周末进阶二班')
  state.denied='attendance:read,user:read,exam:read'
  await back()
  await see('展开全部 5 节')
  for (const label of ['教职工档案','考勤概览','作业与考试','已考勤','课堂考勤']) await absent(label)
  state.expired=true
  await page.locator('uni-button.tile').filter({hasText:'教务课表'}).first().tap()
  await see('登录已失效，请重新登录')
  await absent('星河班')
  assert.equal(state.writes,2)
  finish()
}
