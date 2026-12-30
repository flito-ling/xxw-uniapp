// 只使用合成图片和内存答卷。在任何页面打开前拦截全部请求。
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const root=path.resolve(process.env.GRADING_H5_DIR || 'dist/build/h5'),origin='https://grading.invalid'
const paragraph=text=>({type:'paragraph',inlines:[{type:'text',text}]})
async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  const page=await browser.newPage({viewport:{width:375,height:812},hasTouch:true,serviceWorkers:'block'})
  const errors=[],posts=[],reads=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(4700)
  const sample=async title=>Buffer.from(await page.evaluate(title=>{
    const canvas=document.createElement('canvas')
    canvas.width=620;canvas.height=254
    const c=canvas.getContext('2d')
    c.fillStyle='#faf9f3';c.fillRect(0,0,620,254)
    c.fillStyle='#29475d';c.font='25px sans-serif';c.fillText(title,35,54)
    c.strokeStyle='#a4b5bc';c.strokeRect(25,80,570,144)
    c.fillStyle='#275397';c.font='italic 29px serif'
    c.fillText('2(x + 4) = 14',46,133);c.fillText('x = 7 − 4 = 3',46,188)
    return canvas.toDataURL().split(',')[1]
  },title),'base64')
  const photos={online:await sample('在线作答 · 解题照片'),p1:await sample('整卷第 1 页 · 一、计算题'),p2:await sample('整卷第 2 页 · 二、填空题'),
    crop:await sample('扫描区域 · 第一题'),scan:await sample('数学答题卡 · 第一页')}
  const exam={id:8,name:'七年级数学 · 单元测验',exam_type:'FORMAL_EXAM',status:'FINISHED',purpose:'TEACHING',
    start_time:'2026-12-20 09:00:00',duration:60,answer_modes:'ONLINE,CARD,PHOTO',can_collect:true,grading_mode:'CLASS'}
  const row=(history_id,answer_mode,real_name,student,selected_flag=1)=>({history_id,answer_mode,student,real_name,
    selected_flag,classes:[{class_name:'七年级一班'}],submit_time:'2026-12-20 09:43:00',row_version:1,exam_ended:true,
    max_score:10,is_marked:0,total_score:null,grading_mode:'CLASS'})
  const copies=[row(11,'ONLINE','林晓','S01'),row(12,'PHOTO','周然','S02'),row(13,'CARD','陈一','S03'),
    row(14,'ONLINE','沈宁','S04'),row(15,'CARD','沈宁','S04',null),{student:'S05',real_name:'吴昕'}]
  const paper={sections:[{title:'一元一次方程',items:[
    {question_id:7,question_revision_id:10,unit_scores:{a:6}},{question_id:8,question_revision_id:11,unit_scores:{b:4},blank_scores:{b:{x:2,y:2}}}
  ]}],question_contents:{
    7:{body:{root:{part_id:'a',blocks:[paragraph('解方程 2(x + 4) = 14，写出计算过程。')],response:{kind:'text',marking_type:1}}},
      solutions:{a:{answer:{kind:'text',blocks:[paragraph('x = 3')]}}}},
    8:{body:{root:{part_id:'b',blocks:[paragraph('依次填写等式两边的值。')],response:{kind:'blanks',marking_type:0,blanks:[{blank_id:'x'},{blank_id:'y'}]}}}}
  }}
  const ink={p1:[{color:'#ef3333',tool:'check',width:.01,points:[[.5,.3],[.6,.55],[.8,.2]]}]}
  const initial={8:{b:{status:'MARKED',score:4,blank_scores:{x:2,y:2}}}}
  const grading={},drafts={}
  let learner=null,returned=false
  let denied='',conflict=true,failRead=false,sessionExpired=false
  const snapshot=r=>{
    const photo=r.answer_mode==='PHOTO',card=r.answer_mode==='CARD'
    const data=grading[r.history_id] || (photo?{}:initial)
    return {submitted:true,results_visible:r.exam_ended,scan_card:card,row_version:r.row_version,
      ...(photo?{paper_images:['p1','p2'],paper_annotations:ink,paper_scores:drafts[r.history_id]}:{}),
      items:[{question_id:7,answers:photo?{}:{a:{kind:'text',text:card?'':'详见下图',asset_ids:[card?'crop':'online']}},
        answer_meta:card?{a:{source:'SCAN',marking:'MANUAL'}}:{},grading:data[7] || {}},
        {question_id:8,answers:photo?{}:{b:{kind:'blanks',values:{x:'14',y:'14'}}},grading:data[8] || {}}]}
  }
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname.replace(/^\/api\//,'/')
    if(url.origin===origin && !url.pathname.startsWith('/api/')){
      const file=path.resolve(root,'.'+(p==='/'?'/index.html':p))
      if(!file.startsWith(root+path.sep))return route.abort()
      return route.fulfill({path:file})
    }
    const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT',
      'access-control-expose-headers':'X-Denied-Operations','x-denied-operations':denied}
    if(req.method()==='OPTIONS')return route.fulfill({headers,status:204})
    const role=learner?'ROLE_STUDENT':'ROLE_TEACHER'
    const ok=data=>route.fulfill({headers,json:{code:200,data,permissions:[role]}})
    const image=body=>route.fulfill({headers,contentType:'image/png',body})
    if(p==='/user/login')return route.fulfill({headers,json:{code:200,message:'fixture'}})
    if(p==='/user/me')return sessionExpired?route.fulfill({headers,status:401,json:{code:401}}):ok({account:learner?.student || 'demo',roles:[role]})
    if(learner){
      if(p==='/exam/getExamList/student/'+learner.student)return ok([{...exam,submitted_modes:learner.answer_mode}])
      if(p==='/exam/hasParticipatedExam/'+learner.student)return ok([8])
      if(p==='/exam/getExamHistoryByStudent/'+learner.student)return ok([{...learner,exam_id:8,id:learner.history_id}])
    }
    if(p==='/exam/getExamList/staff/demo')return ok([exam])
    if(p==='/exam/v2/8/grading-changes')return ok([{id:'1',actor:'demo',student:'S01',changed_at:'2026-12-20 11:30:00',
      question_no:1,part_no:1,old_score:5.5,new_score:6,change_kind:'GRADE',answer_mode:'ONLINE',reason:'核对步骤'}])
    if(p==='/exam/v2/8/photo-roster'){
      if(failRead){failRead=false;return route.abort()}
      return ok(copies)
    }
    if(p==='/exam/v2/8/collection'){
      assert.deepEqual(req.postDataJSON(),{history_id:15,previous_id:14})
      copies[3].selected_flag=null;copies[4].selected_flag=1
      copies[3].row_version++;copies[4].row_version++
      return ok(null)
    }
    if(p==='/answer-sheets/histories/13/pages')return ok([{page_id:'9007199254740993',page_no:1}])
    if(p==='/answer-sheets/histories/13/pages/9007199254740993/image')return image(photos.scan)
    const asset=p.match(/^\/question-assets\/(\w+)\/content$/)
    if(asset){
      assert.equal(url.searchParams.get('scope'),'ANSWER')
      const hist=url.searchParams.get('context_id')
      assert.ok(({online:['11','14'],p1:['12'],p2:['12'],crop:['13','15']})[asset[1]].includes(hist))
      reads.push(asset[1])
      return image(photos[asset[1]])
    }
    const match=p.match(/^\/exam\/v2\/histories\/(\d+)\/(paper|answers|grading)$/)
    if(!match)return route.abort()
    const r=copies.find(c=>c.history_id===Number(match[1]))
    assert.ok(r)
    if(match[2]==='paper')return ok(paper)
    if(learner)assert.equal(learner.history_id,r.history_id)
    if(match[2]==='answers'){
      const view=snapshot(r)
      if(learner && !returned){
        view.results_visible=false
        for(const item of view.items)delete item.grading
        delete view.paper_annotations
      }
      return ok(view)
    }
    assert.equal(req.method(),'POST')
    assert.equal(req.headers().authorization,'Bearer fixture')
    assert.ok(r.selected_flag && r.exam_ended && (!r.is_marked || req.postDataJSON().regrade===true))
    const body=req.postDataJSON(),token=req.headers()['idempotency-key']
    assert.ok(token && !posts.some(w=>w.token===token))
    assert.equal(body.expected_version,r.row_version)
    posts.push({token,body,id:r.history_id})
    if(r.history_id===13 && conflict){
      conflict=false;r.row_version++
      return route.fulfill({headers,status:409,json:{code:409}})
    }
    r.row_version++
    if(r.answer_mode==='PHOTO'){
      assert.deepEqual(body.paper_annotations,ink)
      if(!body.finalize){
        drafts[r.history_id]=body.questions
        assert.equal(body.questions[7].a.score,6)
        assert.equal(body.questions[8],undefined)
        return ok({row_version:r.row_version,complete:false,total_score:null})
      }
      assert.deepEqual(body.questions[8].b.blank_scores,{x:2,y:1.5})
      assert.equal(body.questions[8].b.score,3.5)
      delete drafts[r.history_id]
    }else{
      assert.equal(body.questions[8],undefined)
      assert.ok(!('paper_annotations' in body))
    }
    const result=structuredClone({...initial,...body.questions})
    for(const marks of Object.values(result))for(const part of Object.values(marks))part.status='MARKED'
    grading[r.history_id]=result
    r.total_score=result[7].a.score+result[8].b.score
    r.is_marked=1
    if(r.history_id===11)return route.abort()
    return ok({row_version:r.row_version,complete:true,total_score:r.total_score})
  })
  const text=t=>page.getByText(t,{exact:true}).last(),see=t=>text(t).waitFor(),tap=t=>text(t).click()
  const go=async path=>{await page.goto(origin+'/#/pages/'+path);await page.reload()}
  const enter=async name=>page.locator('.sheet').filter({hasText:name}).locator('.copy .primary').first().click()
  const shot=async name=>{
    await page.evaluate(()=>window.scrollTo(0,0))
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.screenshot({path:'dist/teacher-'+name+'.png',fullPage:true})
  }
  const submit=async()=>{await tap('完成批改');await tap('确定')}
  const back=async()=>{await tap('返回收卷名单');await see('林晓')}
  try{
    await page.goto(origin+'/#/pages/login/login')
    await page.locator('input').first().fill('demo')
    await page.locator('input').last().fill('fixture')
    await page.locator('uni-button.action').click()
    await see('进入教师工作台')
    await go('work/work?role=ROLE_TEACHER&feature=teaching')
    await tap('收卷与批改');await see('林晓')
    await see('4 / 5');await shot('roster')
    await tap('未交');await see('吴昕');assert.equal(await text('林晓').count(),0)
    await tap('全部')
    await tap('全部方式 ▾')
    await page.locator('uni-picker-view-column').last().getByText('整卷照片',{exact:true}).click()
    await tap('完成')
    await see('周然')
    assert.equal(await text('林晓').count(),0)
    await tap('整卷照片 ▾')
    await page.locator('uni-picker-view-column').last().getByText('全部方式',{exact:true}).click()
    await tap('完成')
    await enter('林晓')
    await see('点击图片放大')
    const field=page.locator('.score input')
    await field.first().fill('6.5')
    await page.getByText(/请输入 0 至/).waitFor()
    assert.ok(await text('完成批改').evaluate(b=>b.hasAttribute('disabled')))
    await field.first().fill('5.5')
    await page.locator('.feedback textarea').fill('步骤清楚，注意验算。')
    await see('小计 9.5 / 10 分')
    await page.getByText(/请输入 0 至/).waitFor({state:'hidden'})
    await shot('online')
    await tap('完成批改');await tap('取消');assert.equal(posts.length,0)
    await back();await enter('林晓')
    await see('已恢复本次登录的未提交评分')
    assert.equal(await field.first().inputValue(),'5.5')
    await submit()
    await see('已核对评分结果');await see('已批改　9.5 分')
    assert.equal(posts.length,1);assert.equal(posts[0].body.questions[7].a.feedback,'步骤清楚，注意验算。')
    await tap('重新批改')
    await field.first().fill('6')
    await page.locator('.feedback textarea').first().fill('核对步骤')
    await tap('提交重新批改');await tap('取消');assert.equal(posts.length,1)
    await tap('提交重新批改');await tap('确定');await see('已批改　10 分')
    assert.equal(posts[1].body.change_reason,'核对步骤')
    await back();await tap('阅卷修改记录');await see('核对步骤');await tap('收起记录');await enter('周然')
    await see('隐藏批注');await tap('下一页');await see('第 2 / 2 页');await see('点击图片放大')
    await tap('上一页');await see('隐藏批注')
    await tap('满分')
    await page.waitForFunction(()=>document.querySelector('.score input')?.value==='6')
    await see('小计 6 / 10 分')
    await shot('photo')
    await tap('暂存整卷评分');await tap('确定');await see('已核对整卷暂存结果')
    assert.equal(copies[1].is_marked,0)
    await tap('下一页');await see('第 2 / 2 页')
    await tap('下一题')
    await field.first().fill('2');await field.last().fill('1.5')
    await shot('blanks');await submit();await see('已核对评分结果');await see('已批改　9.5 分')
    await tap('重新批改')
    await field.first().fill('5.5')
    await tap('提交重新批改');await tap('确定');await see('已批改　9 分')
    assert.equal(posts.at(-1).body.questions[7].a.score,5.5)
    await back();await enter('陈一')
    await see('答题卡识别结果');await see('点击图片放大')
    assert.equal(await page.getByPlaceholder('未填写').count(),0)
    assert.equal(await text('未填写').count(),0)
    await tap('查看原图');await page.getByText('点击图片放大',{exact:true}).nth(1).waitFor()
    await tap('满分')
    await page.waitForFunction(()=>document.querySelector('.score input')?.value==='6')
    await see('小计 10 / 10 分')
    await shot('card');await submit()
    await see('版本冲突，请核对最新评分')
    assert.equal(await field.first().inputValue(),'')
    await tap('满分');await submit();await see('已核对评分结果');await see('已批改　10 分')
    await tap('重新批改')
    await field.first().fill('4.5')
    await tap('提交重新批改');await tap('确定');await see('已批改　8.5 分')
    assert.equal(posts.at(-1).body.questions[7].a.score,4.5)
    await back()
    await page.locator('.sheet').filter({hasText:'沈宁'}).getByText('查看',{exact:true}).click()
    await see('选用这份答卷计分')
    assert.equal(await text('完成批改').count(),0)
    await tap('选用这份答卷计分');await tap('确定');await see('已核对计分答卷')
    await back()
    await page.setViewportSize({width:320,height:667})
    await shot('roster-small')
    await page.locator('.tabs').getByText('已批改',{exact:true}).click()
    await see('陈一')
    await text('沈宁').waitFor({state:'hidden'})
    assert.equal(await page.locator('.copy').count(),3)
    assert.equal(await text('吴昕').count(),0)
    await shot('complete')
    await page.locator('.tabs').getByText('待批改',{exact:true}).click()
    await see('沈宁')
    assert.equal(await text('陈一').count(),0)
    assert.deepEqual(posts.map(w=>w.id),[11,11,12,12,12,13,13,13])
    for(const id of ['online','p1','p2','crop'])assert.ok(reads.includes(id))
    copies[4].exam_ended=false
    await go('mark/mark?exam=8&history=15');await see('考试尚未结束，暂不能批改')
    copies[4].exam_ended=true;denied='exam:grade'
    await page.reload();await see('当前无批改权限')
    assert.equal(await text('完成批改').count(),0)
    denied='';exam.grading_mode='ASSIGNED'
    await page.reload();await see('当前无整卷查看权限')
    exam.grading_mode='CLASS'
    await go('mark/mark?exam=8&history=999');await see('已交名单中没有这份答卷，请返回刷新')
    failRead=true;await page.reload();await see('重新加载')
    await tap('重新加载');await see('已交名单中没有这份答卷，请返回刷新')
    denied='exam:collect';await page.reload();await see('当前无收卷权限')
    denied='';sessionExpired=true;await page.reload();await page.locator('uni-button.action').waitFor()
    sessionExpired=false
    for(const r of copies.slice(0,3)){
      learner=r
      returned=false
      await page.locator('input').first().fill(learner.student)
      await page.locator('input').last().fill('fixture')
      await page.locator('uni-button.action').click()
      await see('进入学生工作台')
      await go('attempt/attempt?feature=exams&exam=8&results=1')
      await see('成绩暂未公布')
      assert.equal(await text('总分 '+r.total_score).count(),0)
      assert.equal(await page.locator('.mark').count(),0)
      returned=true
      await tap('重新核对状态')
      await see('总分 '+r.total_score)
      await page.locator('.mark').first().waitFor()
      if(r.answer_mode==='ONLINE')await page.getByText(/步骤清楚，注意验算/).waitFor()
      if(r.answer_mode==='PHOTO'){await see('隐藏批注');await see('作答见整卷照片')}
      if(r.answer_mode==='CARD')await see('点击图片放大')
      await tap('下一题')
      await page.getByText(r.answer_mode==='PHOTO'?/得分 3.5 \/ 4/:/得分 4 \/ 4/).waitFor()
      sessionExpired=true;await page.reload();await page.locator('uni-button.action').waitFor()
      sessionExpired=false
    }
    assert.deepEqual(errors,[])
    console.log('教师收卷和评分通过，在线图文断网回读、整卷暂存和分空、卡页复核与冲突、选卷、权限、登录过期和三种学生成绩回看')
  }catch(e){
    console.log(errors,(await page.locator('body').innerText()).slice(-430))
    throw e
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
