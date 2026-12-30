import { list } from '../utils/work.js'

export const examTypes = { exams: ['FORMAL_EXAM'], homework: ['CLASSROOM_PRACTICE'],
  practice: ['SELF_EXERCISE','SELF_ASSESSMENT','REVIEW'] }
export const typeText = { FORMAL_EXAM: '正式考试', CLASSROOM_PRACTICE: '课堂作业',
  SELF_EXERCISE: '自主练习', SELF_ASSESSMENT: '自主测评', REVIEW: '错题重做' }
export const statusText = { PUBLISHED: '未开始', ONGOING: '考试中', FINISHED: '已完成', DRAFT: '未发布' }

export async function exams(ctx) {
  const account = encodeURIComponent(ctx.account)
  const [rows, ids] = await Promise.all([
    ctx.call('exam:read','/exam/getExamList/student/' + account),
    ctx.call('exam:read','/exam/hasParticipatedExam/' + account)
  ])
  const taken = new Set(list(ids).map(String))
  return list(rows).map(row => ({ ...row, participated: taken.has(String(row.id)) }))
}

export const mistakes = ctx => ctx.call('mistakes:read',
  '/incorrectQuestion/getIncorrectQuestionByStudent/' + encodeURIComponent(ctx.account)).then(list)

export const mistakeNote = (ctx,question_id) => ctx.call('mistakes:note',
  '/incorrectQuestion/note', {question_id}, 'GET')

// 考试列表仅在展开详情时读取该场的答题卡配置。
export async function examDetail(ctx,row) {
  const lines = ['发起人　' + (row.created_by || '—')]
  if (['exams','homework'].includes(ctx.key) && (!row.answer_modes || row.answer_modes.split(',').includes('CARD')) && ctx.can('sheet:read')) {
    const info = await ctx.call('sheet:read','/answer-sheets/exams/' + row.id + '/config')
    if (typeof info?.enabled !== 'boolean') throw new Error('答题卡配置异常')
    lines.push(info.enabled ? '已启用答题卡回收' : '未启用答题卡回收')
    if (info.enabled && info.recovery_deadline_at) {
      lines.push('回收截止　' + info.recovery_deadline_at.replace('T',' ').replace('+08:00','（北京时间）'))
    }
  }
  return lines.join('\n')
}

export async function book(ctx) {
  const favorites = ctx.can('collection:read') ? list(await ctx.call('collection:read',
    '/collections/getCollectionList/' + encodeURIComponent(ctx.account))) : []
  const ids = new Set(favorites.map(item => item.question_id))
  const rows = ctx.key === 'mistakes' ? await mistakes(ctx) : favorites
  const summary = new Map()
  for (let i = 0; i < rows.length; i += 100) {
    const batch = rows.slice(i,i+100).map(row => row.question_id)
    const data = await ctx.call('question:read','/questions/findQuestionById',batch)
    for (const q of list(data)) summary.set(q.id, q)
  }
  return rows.map(row => {
    const question = summary.get(row.question_id)
    return { ...row, title:question?.title, subject_id:question?.subject_id ?? row.subject_id,
      pointIds:[question?.knowledge_point_id,...(question?.sub_knowledge_point_ids || [])].filter(Boolean), saved:ids.has(row.question_id) }
  })
}

export function toggleCollection(ctx, row) {
  const payload = { student: ctx.account, question_id: row.question_id }
  return row.saved ? ctx.call('collection:delete','/collections/cancelCollecting',payload,'DELETE')
    : ctx.call('collection:create','/collections/collectQuestion',payload)
}

// 对照 Web StudentQuestionBook.open 和 structured/renderer.js，只显示题干和选项。
export async function questionText(ctx,row) {
  const histories = row.exam_history_id ? [{ id: row.exam_history_id }] :
    list(await ctx.call('exam:history','/exam/getExamHistoryByStudent/' + encodeURIComponent(ctx.account)))
      .filter(h => h.submit_time).reverse()
  for (const h of histories) {
    const path = '/exam/v2/histories/' + encodeURIComponent(h.id)
    const paper = await ctx.call('exam:answers',path + '/paper')
    const root = paper.question_contents?.[row.question_id]?.body?.root
    if (!root) continue
    await ctx.call('exam:answers',path + '/answers')
    const blocks = items => (items || []).map(b => {
      if (b.type === 'math') return b.latex
      if (b.type === 'paragraph') return b.inlines.map(i => i.type === 'math' ? i.latex : i.text).join('')
      return '【图表等内容请在 Web 端查看】'
    }).join('\n')
    function part(p) {
      const sections = [p.label,blocks(p.blocks)]
      p.response?.options?.forEach((o,i) => sections.push(String.fromCharCode(65+i) + '. ' + blocks(o.blocks)))
      p.children?.forEach(child => sections.push(part(child)))
      return sections.filter(Boolean).join('\n')
    }
    return part(root) || '请在 Web 端查看完整题目'
  }
  return '暂无可查看的历史试题'
}
