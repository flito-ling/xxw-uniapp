module.exports = async args => {
  const { state, see, tap, shot, back, menu, search, finish } = await require('./work-fixture.cjs')(args,'ADMINISTRATOR')
  await menu('教务课表')
  await see('创意绘画')
  await see('东校区 音乐厅')
  for (const term of ['四年级','东校区','示例学员','音乐厅']) {
    await search(term)
    await see('创意绘画')
  }
  await shot('timetable')
  await search('没有的班级')
  await see('没有匹配的课程')
  await search('')
  state.offline = true
  await tap('上周')
  await see('重新加载')
  state.offline = false
  await tap('重新加载')
  await see('当天没有排课')
  await tap('回到今天')
  await see('创意绘画')
  await back()
  await see('常用功能')
  finish()
}
