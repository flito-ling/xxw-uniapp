// 仅供 PARENT_PREVIEW 构建。固定演示日 2026-12-28，所有余额、考勤与成绩为独立样例。
export const children = [
  { id: 'summer', name: '林知夏', grade: '六年级 · 启航一班', teacher: '陈老师', balances: [12, 8] },
  { id: 'spring', name: '林小满', grade: '四年级 · 星光二班', teacher: '周老师', balances: [6, 10] }
]
export const subjects = ['数学', '英语']
export const feedbacks = [
  {
    id: 'math3', subject: 0, title: '数学 · 第三单元测试', date: '12月26日', score: 92, previous: 86,
    comment: '分数运算掌握得很扎实，应用题中还需要留意单位“1”的变化。',
    strong: '分数运算', weak: '比较对象与单位“1”',
    practice: '先圈出每道题的比较对象，再画线段图。建议周末重做第 12、16 题。',
    family: '让孩子说出画图的依据，周日一起核对错题。', files: ['review', 'line']
  },
  {
    id: 'reading', subject: 1, title: '英语 · 阅读专项测评', date: '12月19日', score: 88,
    comment: '能准确抓住段落主旨，细节题的定位速度还有提升空间。',
    strong: '概括主旨', weak: '定位时间和地点',
    practice: '每天读一篇短文，标出支持答案的原句。', family: '请孩子读出判断依据。', files: ['read']
  },
  {
    id: 'math2', subject: 0, title: '数学 · 第二单元测试', date: '12月12日', score: 86,
    comment: '计算步骤很清晰，注意检查分数约分是否彻底。',
    strong: '计算步骤', weak: '彻底约分',
    practice: '每天完成三道约分练习。', family: '请孩子检查结果是否已是最简分数。', files: ['paper']
  }
]
export const reports = [
  {
    id: 'math', subject: 0, file: 'mathReport', feedback: 'math3', practice: 'line',
    summary: '本月 2 次测评，86 分 → 92 分，平均 89 分。', comment: '分数计算步骤更加规范，约分失误明显减少。',
    goal: '每周完成两道两步应用题，向家长讲清楚每一步的比较对象。',
    skills: [['分数运算', 92], ['几何图形', 85], ['应用题', 65]]
  },
  {
    id: 'english', subject: 1, file: 'englishReport', feedback: 'reading', practice: 'read',
    summary: '本月 1 次测评，阅读理解 88 / 100 分。', comment: '段落主旨判断准确，细节题偶尔漏读时间条件。',
    goal: '每周完成三篇阅读练习，请家长检查是否标出了答案依据。',
    skills: [['主旨判断', 95], ['词义推断', 85], ['细节定位', 70]]
  }
]
const reportText = reports.map(r => [r.summary, r.comment, r.goal].join('\n\n'))
export const files = [
  ['mathReport', '12 月数学学习报告', 0, '报告', '12月28日', reportText[0]],
  ['englishReport', '12 月英语学习报告', 1, '报告', '12月28日', reportText[1]],
  ['review', '第三单元 · 试卷讲评', 0, '试卷', '12月26日',
    '第 12 题　找准比较对象\n\n图书角有 40 本故事书，科技书比故事书少 ¼。科技书有多少本？\n\n40 × (1 − ¼) = 30（本）\n\n老师批注\n“比故事书少”说明故事书的数量是单位“1”。请用同样的思路再试试第 16 题。'],
  ['line', '应用题 · 线段图专项练习', 0, '练习', '12月26日',
    '书架上有 48 本故事书，漫画书比故事书少 ⅓。请画出两种书的数量关系，再求漫画书的数量。\n\n思考题：如果漫画书多 ⅓，线段图要怎样调整？'],
  ['read', '英语阅读 · 细节定位练习', 1, '练习', '12月19日',
    'Emma visits the library every Friday. This week she went on Thursday because the library was closed on Friday.\n\nWhich day did Emma visit this week?\n\n请标出原文依据。'],
  ['paper', '第二单元 · 批改试卷', 0, '试卷', '12月12日', '第 8 题　12/18 = 6/9\n\n老师批注：还可以继续约分。分子和分母同时除以 3，得到 2/3。'],
  ['fraction', '分数运算 · 练习单', 0, '练习', '11月30日', '把以下分数约成最简分数。\n\n① 18/24　② 35/49　③ 42/56']
].map(([id, title, subject, kind, date, content]) => ({ id, title, subject, kind, date, content }))

export const lessons = [
  ['21', '12月21日 周一', 0, '出勤', '扣减 1 节'],
  ['22', '12月22日 周二', 1, '请假', '未扣课'],
  ['23', '12月23日 周三', 0, '缺勤', '扣减 1 节'],
  ['24', '12月24日 周四', 1, '补课', '扣减 1 节'],
  ['25', '12月25日 周五', 0, '取消', '已返还 1 节'],
  ['26', '12月26日 周六', 0, '出勤', '扣减 1 节'],
  ['27', '12月27日 周日', 1, '出勤', '扣减 1 节'],
  ['29', '12月29日 周二', 0, '待上课', '待结算'],
  ['31', '12月31日 周四', 1, '待上课', '待结算'],
  ['05', '1月5日 周二', 0, '待上课', '待结算'],
  ['07', '1月7日 周四', 1, '待上课', '待结算']
].map(([id, date, subject, status, charge], i) => ({
  id, date, subject, status, charge, week: i < 7 ? 0 : i < 9 ? 1 : 2,
  time: subject ? '17:00–18:30' : '18:30–20:00', room: subject ? '205 教室' : '302 教室'
}))
const entries = [
  [['26', '正常上课', -1], ['25', '取消返还', 1], ['25', '预扣课时', -1], ['23', '缺勤扣减', -1], ['21', '正常上课', -1]],
  [['27', '正常上课', -1], ['24', '补课扣减', -1]]
]
// 仅构造示例流水。正式数据必须由教务台账直接提供，不能从签到推算。
export function samplePackage(child, subject) {
  const remaining = child.balances[subject]
  const total = subject ? 20 : 30
  let opening = remaining
  const rows = entries[subject].map(([lesson, reason, delta], i) => {
    const balance = opening
    opening -= delta
    return { id: String(i), lesson, reason, delta, balance, date: lessons.find(x => x.id === lesson).date }
  })
  return { total, remaining, used: total - remaining, opening, rows, low: remaining <= 6 }
}
export const messages = [
  ['notice', '学校', '元旦放假安排', '12月28日', 'notice', 'holiday'],
  ['next', '课程', '明天有数学课', '12月28日', 'lesson', '29'],
  ['report', '学习', '12 月数学报告已发布', '12月28日', 'report', 'math'],
  ['attend', '考勤', '英语课已签到', '12月27日', 'lesson', '27'],
  ['charge', '课时', '英语课时扣减 1 节', '12月27日', 'hours', '1'],
  ['feedback', '学习', '陈老师发布了考试反馈', '12月26日', 'feedback', 'math3']
].map(([id, type, title, date, target, key]) => ({ id, type, title, date, target, key }))
