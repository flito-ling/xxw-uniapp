import { family } from './family.js'

const destinations = {
  feedback: ['feedback', '考试反馈'], inbox: ['inbox', '消息中心'], notice: ['inbox', '学校通知'],
  lesson: ['academic', '课程详情'], week: ['academic', '周课表'], attendance: ['academic', '考勤记录'],
  hours: ['academic', '课时明细'], report: ['report', '阶段报告'],
  library: ['library', '学习资料中心'], file: ['library', '文件预览'],
  contact: ['account', '联系老师'], school: ['account', '联系学校'], profile: ['account', '学生档案'],
  invite: ['account', '学校邀请'], wechat: ['account', '微信提醒']
}
export const hint = title => uni.showToast({ title, icon: 'none' })
export function go(target, id = '') {
  const [name] = destinations[target]
  const url = '/pages/parent/' + name + '?view=' + target + '&id=' + encodeURIComponent(id) + '&child=' + family.child.value.id
  const stack = getCurrentPages()
  const previous = stack[stack.length - 2]
  const last = previous?.options || previous?.$page?.options
  if (last?.child === family.child.value.id && last.view === target && last.id === String(id)) {
    return uni.navigateBack()
  }
  if (stack.length >= 9) return hint('请先返回上一页再打开')
  uni.navigateTo({ url, fail: () => hint('暂时无法打开，请重试') })
}
export function validPage(query, name) {
  const route = destinations[query.view]
  if (route?.[0] !== name || query.child !== family.child.value.id) return false
  uni.setNavigationBarTitle({ title: route[1] + ' · 预览' })
  return true
}
export function home() {
  uni.reLaunch({ url: '/pages/parent/index' })
}
