// 仅对已构建的 H5 运行。路由拦截所有请求，不连接业务环境。
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
const root = path.resolve('dist/build/h5')
const origin = 'https://attempt.invalid'
const paragraph = text => ({type:'paragraph',inlines:[{type:'text',text}]})
async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  const page = await browser.newPage({viewport:{width:375,height:812},hasTouch:true})
  const errors = []
  page.on('pageerror',e => errors.push(e.message))
  page.setDefaultTimeout(5000)
  let started = false, submitted = false, published = false, version = 0, values = {}, submits = 0
  let fail = true, homework = false, conflict = false, staff = false, switched = false
  let answerUploads=0,photo=false, uploads=0, photoSubmits=0
  const png=Buffer.from(await page.evaluate(()=>{
    const canvas=document.createElement('canvas')
    canvas.width=640;canvas.height=240
    const c=canvas.getContext('2d')
    c.fillStyle='#f4f7fa';c.fillRect(0,0,640,240)
    c.fillStyle='#344b67';c.font='28px sans-serif'
    c.fillText('解题过程   ·   测试样张',35,54)
    c.fillText('3x + 6 = 12',35,121);c.fillText('x = (12 − 6) ÷ 3 = 2',35,188)
    return canvas.toDataURL().split(',')[1]
  }),'base64')
  await page.route('**/*',async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname
    if (url.origin === origin) {
      const file = path.resolve(root,'.'+(p==='/'?'/index.html':p))
      if (!file.startsWith(root+path.sep)) return route.abort()
      return route.fulfill({path:file})
    }
    const headers = {'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT'}
    if (req.method()==='OPTIONS') return route.fulfill({headers,status:204})
    const role = staff ? req.headers()['x-active-role'] || 'ROLE_ADMINISTRATOR' : 'ROLE_STUDENT'
    const ok = data => route.fulfill({headers,json:{code:200,data,permissions:[role]}})
    if (p==='/user/login') return route.fulfill({headers,json:{code:200,message:'fixture'}})
    if (p==='/user/me') {
      if (role==='ROLE_TEACHER') switched = true
      return ok({account:'demo',roles:staff?['ROLE_ADMINISTRATOR','ROLE_TEACHER']:[role],real_name:'测试'})
    }
    if (p==='/attendance/getAbsentRecord/demo') return ok([{id:90,student:'demo',attendance_id:2,status:'LEAVE',makeup_attendance_id:3}])
    if(photo && p==='/exam/getExamList/student/demo')return ok([{id:1,name:'拍照考试',exam_type:'FORMAL_EXAM',
      answer_modes:'PHOTO',status:'ONGOING',duration:40,submitted_modes:photoSubmits?'PHOTO':''}])
    if(p==='/exam/v2/1/photo-history')return ok({history_id:11,row_version:4})
    if(p==='/question-assets'){
      assert.equal(url.searchParams.get('scope'),'ANSWER')
      assert.equal(url.searchParams.get('context_id'),'11')
      assert.equal(req.headers().authorization,'Bearer fixture')
      assert.match(req.headers()['content-type'],/multipart/)
      if(!photo){
        answerUploads++
        if(answerUploads===1)return route.abort()
        return ok({asset_id:'written-'+answerUploads})
      }
      uploads++
      if(uploads===1)return route.abort()
      return ok({asset_id:'photo'+uploads})
    }
    if(p==='/exam/v2/histories/11/paper-images'){
      assert.equal(req.method(),'PUT')
      assert.deepEqual(req.postDataJSON(),{expected_version:4,asset_ids:['photo2','photo3']})
      photoSubmits++;submitted=true;return route.abort()
    }
    if(p.startsWith('/question-assets/written-'))return route.fulfill({headers,contentType:'image/png',body:png})
    if(p==='/question-assets/photo/content')return route.fulfill({headers,contentType:'image/png',body:png})
    if (p==='/exam/getExamList/student/demo') return ok([{id:1,name:'数学',exam_type:homework?'CLASSROOM_PRACTICE':'FORMAL_EXAM',
      answer_modes:'ONLINE',status:submitted?'FINISHED':'ONGOING',duration:40,submitted_modes:submitted?'ONLINE':''}])
    if (p==='/exam/hasParticipatedExam/demo') return ok(submitted?[1]:[])
    if (p==='/exam/getExamHistoryByStudent/demo') return ok(started?[{id:11,student:'demo',exam_id:1,answer_mode:'ONLINE',
      submit_time:submitted?'2026-12-29':null,is_marked:1,total_score:10}]:[])
    if (p==='/exam/startExam') { started=true; return ok(11) }
    if (p==='/question-assets/chart/content') {
      assert.equal(url.searchParams.get('context_id'),'11')
      assert.equal(url.searchParams.get('scope'),'BODY')
      return route.fulfill({headers,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')})
    }
    const part = {part_id:'a',blocks:[paragraph('三大于二'),{type:'math',latex:'3>2'}],response:{kind:'boolean'}}
    const body = homework ? {part_id:'root',blocks:[{type:'image',asset_id:'chart'}],children:[part,
      {part_id:'b',blocks:[paragraph('按顺序填空')],response:{kind:'blanks',blanks:[{blank_id:'x'},{blank_id:'y'}]}},
      {part_id:'c',blocks:[],response:{kind:'text'}},
      ...['single_choice','multiple_choice'].map(kind=>({part_id:kind,blocks:[],response:{kind,
        options:['甲','乙'].map(option_id=>({option_id,blocks:[paragraph(option_id)]}))}}))
    ]} : part
    if (p==='/exam/v2/histories/11/paper') return ok({sections:[{title:'判断题',items:[{question_id:7,question_revision_id:10,unit_scores:{a:10}}]}],
      question_contents:{7:{body:{root:body},
        solutions:{a:{answer:{kind:'boolean',value:true},analysis:[paragraph('已公开解析')]}}}}})
    if (p==='/exam/v2/histories/11/answers') return ok({submitted,results_visible:published,
      paper_images:photo?['photo']:[],paper_annotations:{photo:[{color:'#ef3333',tool:'check',width:.01,points:[[.1,.1],[.4,.5]]}]},
      server_now:'2026-12-29T09:00:00+08:00',exam_ends_at:'2026-12-29T09:40:00+08:00',
      items:[{question_id:7,answers:values,row_version:version,grading:{a:{status:'MARKED',score:10,feedback:'批改成功'}}}]})
    if (p==='/exam/v2/histories/11/answers/7') {
      if (fail) { fail=false; return route.abort() }
      if (conflict) { conflict=false; version++; values={a:{kind:'boolean',value:false}}; return route.fulfill({headers,status:409,json:{code:409}}) }
      const data = req.postDataJSON()
      assert.equal(data.expected_version,version)
      values = data.answers
      return ok({row_version:++version})
    }
    if (p==='/exam/submitExam') {
      assert.equal(values.a.value,true)
      submitted=true; submits++
      return route.abort()
    }
    return route.abort()
  })
  const text = t => page.getByText(t,{exact:true}).last()
  const tap = t => text(t).click()
  const go = async path => { await page.goto(origin+'/#/pages/'+path); await page.reload() }
  try {
    await page.goto(origin+'/#/pages/login/login')
    await page.locator('input').first().fill('demo')
    await page.locator('input').last().fill('fixture')
    await page.locator('uni-button.action').click()
    await text('进入学生工作台').waitFor()
    await go('work/work?role=ROLE_STUDENT&feature=absences')
    await text('关联补课单 #3').waitFor()
    await go('work/work?role=ROLE_STUDENT&feature=exams')
    await tap('进入线上作答')
    await tap('开始考试')
    await text('三大于二').waitFor()
    await page.locator('.katex').first().waitFor()
    await tap('正确')
    await tap('核对服务器答案')
    await tap('保存答案')
    await text('已同步').waitFor()
    await page.reload()
    await text('已答 1 / 1').waitFor()
    assert.equal(values.a.value,true)
    conflict=true
    await tap('清空选择')
    await tap('核对服务器答案')
    await tap('采用服务器答案')
    await tap('正确')
    await tap('交卷')
    await tap('确定')
    await text('成绩暂未公布').waitFor()
    assert.equal(submits,1)
    assert.equal(await text('已公开解析').count(),0)
    assert.equal(await text('总分 10').count(),0)
    published=true
    await tap('重新核对状态')
    await text('总分 10').waitFor()
    await text('已公开解析').waitFor()
    assert.ok(await page.evaluate(()=> document.documentElement.scrollWidth<=window.innerWidth))
    homework=true; started=submitted=published=false; values={}; version=0
    await go('attempt/attempt?feature=homework&exam=1')
    await tap('开始作业')
    await tap('正确')
    await text('放大图片 ↗').waitFor()
    await page.locator('.field input').first().fill('1')
    await page.locator('.field input').last().fill('2')
    await page.locator('.field textarea').fill('分步计算')
    const addImage=async()=>{
      const event=page.waitForEvent('filechooser')
      await page.locator('.field .add').click()
      await (await event).setFiles({name:'solution.png',mimeType:'image/png',buffer:png})
      await text('上传并保存').waitFor()
      assert.ok(await text('提交作业').evaluate(b=>b.hasAttribute('disabled')))
    }
    await addImage(); await tap('取消添加');assert.equal(answerUploads,0)
    await addImage(); await tap('上传并保存');await tap('重新上传')
    await text('移除第 1 张').waitFor()
    await text('已同步').waitFor()
    assert.deepEqual(values.c,{kind:'text',text:'分步计算',asset_ids:['written-2']})
    await tap('移除第 1 张');await text('已同步').waitFor()
    assert.deepEqual(values.c.asset_ids,[])
    await addImage();await tap('上传并保存')
    await text('移除第 1 张').waitFor()
    await page.locator('.field textarea').evaluate(e=>e.scrollIntoView({block:'center'}))
    await page.screenshot({path:'dist/online-answer.png'})
    const choices = page.locator('.choice').filter({hasText:/甲|乙/})
    await choices.nth(1).click()
    await choices.nth(2).click()
    await choices.nth(3).click()
    await text('已答 1 / 1').waitFor()
    await tap('提交作业')
    await tap('确定')
    await text('已交卷').waitFor()
    assert.equal(submits,2)
    assert.deepEqual(values.b.values,{x:'1',y:'2'})
    assert.equal(values.c.text,'分步计算')
    assert.deepEqual(values.c.asset_ids,['written-3'])
    assert.equal(await page.locator('.field .add').count(),0)
    assert.deepEqual(values.single_choice.option_ids,['乙'])
    assert.deepEqual(values.multiple_choice.option_ids,['甲','乙'])
    photo=true;homework=false;submitted=false
    await go('work/work?role=ROLE_STUDENT&feature=exams')
    await tap('整卷拍照交卷')
    const chooser=page.waitForEvent('filechooser')
    await tap('拍照或选图')
    await (await chooser).setFiles({name:'paper.png',mimeType:'image/png',buffer:png})
    await text('确认提交 1 页').waitFor()
    const second=page.waitForEvent('filechooser')
    await tap('拍照或选图')
    await (await second).setFiles({name:'page2.png',mimeType:'image/png',buffer:png})
    await tap('上移')
    await page.evaluate(()=>window.scrollTo(0,0))
    await page.screenshot({path:'dist/paper-answer.png',fullPage:true})
    await tap('确认提交 2 页');await tap('确定')
    await page.getByText(/尚未确认交卷/).waitFor()
    assert.equal(photoSubmits,0)
    await tap('确认提交 2 页');await tap('确定')
    await text('已核对整卷照片提交成功').waitFor()
    assert.equal(photoSubmits,1)
    await go('attempt/attempt?feature=exams&exam=1&results=1')
    await text('点击图片放大').waitFor()
    assert.equal(await text('隐藏批注').count(),0)
    published=true
    await tap('重新核对状态');await tap('隐藏批注');await tap('显示批注')
    await page.locator('.overlay').first().waitFor()
    staff=true
    await go('index/index')
    await page.locator('uni-button.role').filter({hasText:'教师'}).click()
    await text('进入教师工作台').waitFor()
    assert.ok(switched)
    assert.deepEqual(errors,[])
    console.log('H5 身份、考勤、正式考试、作业、断网、冲突、交卷回读与公布通过')
  } catch(e) {
    console.log(errors, (await page.locator('body').innerText()).slice(-480))
    throw e
  } finally { await browser.close() }
}
run().catch(e=>{ console.error(e); process.exitCode=1 })
