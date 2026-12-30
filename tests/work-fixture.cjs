const assert = require('node:assert/strict')

module.exports = async ({ page, origin, check, width }, role, scenario) => {
  const state = { role, denied: '', saved: false, submitted: false, writes: 0, failures: [], offline: false }
  const today = await page.evaluate(() => {
    const d = new Date()
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0')
  })
  const teacher = ['TEACHER','ROOT'].includes(role) ? 'demo' : 'staff'
  const lesson = { id: 9, teacher, class_id: 1, course_id: 2, day_of_week: new Date().getDay() || 7,
    start_time: '09:30:00', end_time: '10:20:00', start_date: today, end_date: today, status: 'ACTIVE',
    teacher_name: '示例教师', classroom_name: '东楼二层' }
  const record = { id: 13, class_id: 1, course_id: 2, class_course_id: 9, attendance_date: today,
    present_count: 1, absent_count: 0 }
  const exam = { status: 'ONGOING', duration: 45, start_time: today + ' 10:30:00' }
  const questions = { 5: { body: { root: { blocks: [{ type: 'paragraph', inlines: [{ type: 'text',text: '题干示例' }] }] } } } }
  const routes = {
    'GET /user/getStaffList': () => [{ account: 'staff', real_name: '示例教师' }],
    'GET /exam/getExamList/staff/demo': () => state.draft ? [
      { ...exam, id: 7, name: '课堂写生', status: 'DRAFT', created_by: 'demo', exam_type: 'CLASSROOM_PRACTICE', purpose: 'TEACHING' }
    ] : [],
    'GET /class/getClassList': () => [{ id: 1, class_name: '星河班' }],
    'GET /class/getTeacherList/1': () => [{ account: teacher }],
    'GET /class/getStudentList/1': () => {
      const students=[{ account:'demo', real_name:'示例学员' }]
      const status=[state.suspended ? 'ABSENT' : 'ENROLLED']
      if(state.replacement){
        students.push({account:'new',real_name:'新学员'})
        status.push('ENROLLED')
      }
      return {students,status}
    },
    'POST /user/getStudent': body => [{ account: body.account, from_school: '示例学校', grade_id: 4 }],
    'GET /questions/getGradeList': () => ({ 4: '四年级' }),
    'POST /course/selectArrangedCourse': body => {
      assert.equal(body.status[0],'ACTIVE')
      if (body.status.length > 1) assert.deepEqual(body.status,['ACTIVE','ENDED'])
      return [{ arranged_course_info: lesson, course_info: { name: '创意绘画' } }]
    },
    'GET /course/workbench/timetable': (_,url) => {
      assert.ok(url.searchParams.get('start') && url.searchParams.get('end'))
      if (state.noLessons) return { schools:[], members:[], lessons:[] }
      return { schools: [{ id: 3, name: '东校区' }], members: [{ account: 'demo', real_name: '示例学员', class_id: 1 }],
        lessons: [{ id: 9, day: today, class_id: 1, course_name: '创意绘画', class_name: '星河班', grade_name: '四年级',
          ordinal: 2, school_id: 3, room_name: '音乐厅', start_time: '09:30:00', end_time: '10:20:00' }] }
    },
    'GET /exam/getExamList/student/demo': () => [
      ...Array.from({ length: 11 },(_,i) => ({ ...exam, id: i+1, exam_type: 'FORMAL_EXAM', name: '测验编号' + (i+1) })),
      { ...exam, id: 22, exam_type: 'CLASSROOM_PRACTICE', name: '课堂巩固' },
      { ...exam, id: 23, exam_type: 'SELF_EXERCISE', name: '练习示例' }
    ],
    'GET /exam/hasParticipatedExam/demo': () => [1],
    'GET /answer-sheets/exams/1/config': () => ({ enabled: true, recovery_deadline_at: today + 'T19:30:00+08:00' }),
    'GET /incorrectQuestion/getIncorrectQuestionByStudent/demo': () => [{ question_id: 5, wrong_count: 2, exam_history_id: 17 }],
    'GET /collections/getCollectionList/demo': () => state.saved ? [{ question_id: 5 }] : [],
    'POST /questions/findQuestionById': ids => ids.map(id => ({ id, title: '几何图形' })),
    'GET /exam/getExamHistoryByStudent/demo': () => [{ id: 17, submit_time: today }],
    'GET /exam/v2/histories/17/paper': () => ({ question_contents: questions }),
    'GET /exam/v2/histories/17/answers': () => ({ results_visible: false }),
    'POST /collections/collectQuestion': body => {
      assert.equal(body.student,'demo'); assert.equal(String(body.question_id),'5')
      state.writes++; state.saved = true
    },
    'DELETE /collections/cancelCollecting': body => {
      assert.equal(body.student,'demo'); assert.equal(String(body.question_id),'5')
      state.writes++; state.saved = false
    },
    'POST /attendance/getAttendanceInfo': body => {
      if (['ROOT','ADMINISTRATOR'].includes(role) && !body.class_id) {
        assert.equal(body.attendance_date,today)
        return state.submitted ? [record] : []
      }
      assert.equal(String(body.class_id),'1')
      return state.submitted ? [record] : []
    },
    'GET /attendance/getAbsentRecord/demo': () => [{id:12,student:'demo',attendance_id:9,status:'LEAVE',remark:'事假',makeup_attendance_id:10}],
    'POST /analysis/teacher/students': body => {
      assert.deepEqual(body,{student:'demo',exam_limit:3})
      return {summary:{exam_count:2,absent_count:0,score_rate:0.875}}
    },
    'POST /analysis/teacher/classes': body => {
      assert.deepEqual(body,{class_ids:[1],exam_limit:3})
      return {summary:{exam_count:0}}
    },
    'POST /attendance/checkIsAttendanceAvailable': body => {
      assert.equal(body.class_course_id,9)
      assert.equal(body.attendance_date,today)
    },
    'POST /attendance/startAttendance': body => {
      assert.equal(body.attendance.teacher,'demo')
      assert.equal(body.attendance.class_course_id,9)
      assert.equal(body.attendance_records[0].status,'PRESENT')
      assert.equal(body.attendance_records[0].remark,'已到')
      state.writes++; state.submitted = true
    },
    'GET /attendance/getAttendanceRecordInfo/13': () => [{ student: 'demo', status: 'PRESENT',remark: '已到' }]
  }
  if (scenario) Object.assign(routes, scenario(state, today))
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === origin) return route.fallback()
    if (!['xhr','fetch'].includes(req.resourceType())) return route.fallback()
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET,POST,DELETE', 'access-control-expose-headers': 'X-Denied-Operations',
      'X-Denied-Operations': state.denied }
    if (req.method() === 'OPTIONS') return route.fulfill({ headers, status: 204 })
    const key = req.method() + ' ' + url.pathname
    try {
      if (key === 'POST /user/login') return route.fulfill({ headers, json: { code: 200,message: 'fixture' } })
      assert.equal(req.headers().authorization,'Bearer fixture')
      if (key === 'GET /user/me') return route.fulfill({ headers, json: { code: 200,permissions: ['ROLE_' + state.role] } })
      if (state.expired) return route.fulfill({ headers, json: { code: 401 } })
      if (state.offline || (state.attendanceOffline && key === 'POST /attendance/getAttendanceInfo')) return route.abort()
      assert.ok(routes[key],key)
      if (state.rejectAttendance && key === 'POST /attendance/startAttendance') {
        state.rejectAttendance = false
        return route.fulfill({ headers, json: { code: 400 } })
      }
      if (state.revoked && key === 'GET /answer-sheets/exams/1/config') {
        headers['X-Denied-Operations'] = 'exam:read'
        return route.fulfill({ headers, status: 403, json: { code: 403 } })
      }
      const data = routes[key](req.postData() ? req.postDataJSON() : null,url)
      if (key === 'POST /course/selectArrangedCourse' && state.delayNext) {
        state.delayNext = false
        await state.delay
      }
      if (state.lostResponse && key === 'POST /attendance/startAttendance') return route.abort()
      return route.fulfill({ headers, json: { code: 200, data: data ?? null } })
    } catch (e) { state.failures.push(key + ' ' + e.message); return route.abort() }
  })
  const text = name => page.getByText(name,{ exact: true }).filter({ visible: true }).first()
  const see = async name => {
    try { await check(name,text(name)) }
    catch (e) { throw Error(name + ' ' + state.failures.join() + ' ' + (await page.locator('body').innerText()).slice(-220) + e.message) }
  }
  const tap = async name => { await see(name); await text(name).tap() }
  const shot = name => page.screenshot({ path: 'dist/' + width + '-' + name + '.png', scale: 'css' })
  const back = async () => { await page.locator('.uni-page-head-btn').filter({ visible: true }).first().tap() }
  const menu = async name => {
    await see('常用功能')
    const tile = page.locator('uni-button.tile').filter({ hasText: name, visible: true }).first()
    await check(name,tile)
    await tile.tap()
    await page.waitForURL(url => !url.hash.endsWith('feature=home'))
  }
  const search = async term => page.locator('.search input').filter({ visible: true }).first().fill(term)
  await page.goto(origin + '/#/pages/login/login')
  await page.locator('input').first().fill('demo')
  await page.locator('input').last().fill('test-only')
  await page.locator('uni-button.action').tap()
  const labels = { STUDENT: '学生', TEACHER: '教师', ADMINISTRATOR: '教务', ROOT: '管理员' }
  await see('进入' + labels[role] + '工作台')
  if (['ROOT','ADMINISTRATOR'].includes(role)) {
    assert.equal(await page.locator('.role').count(),0)
    assert.equal(await page.getByText(/家长入口|孩子的学习报告/).count(),0)
    await shot(role.toLowerCase()+'-account')
  }
  await tap('进入' + labels[role] + '工作台')
  await see('常用功能')
  return { state, see, tap, shot, back, menu, search, text, today, finish() { assert.deepEqual(state.failures,[]) } }
}
