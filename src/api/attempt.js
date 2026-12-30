import { imageUrl } from '../utils/answerImages.js'
import { list } from '../utils/work.js'

// 只在同一次登录内跨页面保留未同步输入。会话对象在身份切换、登出后失效。
const drafts = new WeakMap()
export function remember(owner,id,row) {
  if (!drafts.has(owner)) drafts.set(owner,new Map())
  const store = drafts.get(owner)
  if (!store.has(id)) store.set(id,new Map())
  const entries = store.get(id)
  if (row.dirty) {
    entries.set(row.question_id,{values:row.values,version:row.version,
      revision:row.question_revision_id,conflict:!!row.conflict})
  } else {
    entries.delete(row.question_id)
    if (!entries.size) store.delete(id)
  }
}
export function recover(owner,id,item) {
  const cached = drafts.get(owner)?.get(id)?.get(item.question_id)
  if (cached && cached.revision === item.question_revision_id) return { ...cached,dirty:true }
}
export function clearDraft(owner,id) {
  drafts.get(owner)?.delete(id)
}

export function modes(row) {
  return (row.answer_modes || (row.paper_photo_enabled ? 'PHOTO' : 'ONLINE,CARD')).split(',')
}
export function canStart(row) {
  return ['FORMAL_EXAM','CLASSROOM_PRACTICE'].includes(row.exam_type) &&
    !row.previous_enrollment && row.status === 'ONGOING' && modes(row).includes('ONLINE') &&
    !(row.submitted_modes || '').split(',').includes('ONLINE')
}
export function canResume(ctx,row) {
  const operation = {REVIEW:'mistakes:review',SELF_EXERCISE:'learning:exercise'}[row.exam_type]
  return !!operation && ctx.can(operation) && ctx.can('exam:take') && !row.participated &&
    (row.exam_type === 'REVIEW' || row.status === 'ONGOING')
}
export async function histories(ctx, exam) {
  const rows = await ctx.call('exam:history','/exam/getExamHistoryByStudent/' + encodeURIComponent(ctx.account))
  return list(rows).filter(h => h.student === ctx.account && String(h.exam_id) === String(exam.id))
}
function integer(id) {
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) throw new Error('无效的考试或答卷编号')
  return Number(id)
}
export async function start(ctx, exam) {
  if (!canStart(exam)) throw new Error('当前场次不允许线上作答')
  return integer(await ctx.call('exam:take','/exam/startExam',{ exam_id: integer(exam.id) }))
}
export const submit = (ctx, id) => ctx.call('exam:take','/exam/submitExam',{ id: integer(id) })
export const paper = (ctx,id) => ctx.call('exam:answers','/exam/v2/histories/' + integer(id) + '/paper')
export const answers = (ctx,id) => ctx.call('exam:answers','/exam/v2/histories/' + integer(id) + '/answers')

// 微信端也可使用 PUT。保留本题其他小问及扫描内容，版本不符时由服务端拒绝。
export async function save(ctx, id, item, version, values) {
  const result = await ctx.call('exam:take','/exam/v2/histories/' + integer(id) + '/answers/' +
    encodeURIComponent(item.question_id), {
      revision_id: item.question_revision_id, expected_version: version, answers: values
    }, 'PUT')
  if (!Number.isSafeInteger(result?.row_version) || result.row_version <= version) throw new Error('保存结果待核对')
  return result.row_version
}
export async function imageSource(ctx,id,asset,scope) {
  const response = await ctx.call('question:read','/question-assets/' + encodeURIComponent(asset) + '/content',
    { context_type: 'EXAM_HISTORY', context_id: integer(id), scope }, 'GET', true)
  const mime = Object.entries(response.header || {}).find(([key]) => key.toLowerCase() === 'content-type')?.[1]?.split(';')[0]
  if (!/^image\/(png|jpeg|webp|gif)$/i.test(mime)) throw new Error('题图格式异常')
  return imageUrl(response.data,mime)
}

export function flatten(part) {
  return [part, ...(part.children || []).flatMap(flatten)]
}
export function questions(doc) {
  const rows = list(doc?.sections).flatMap(s => list(s.items).map(item => {
    const content = doc.question_contents?.[item.question_id]
    const parts = flatten(content.body.root)
    for (const p of parts) {
      if (p.children?.length) continue
      if (!['single_choice','multiple_choice','boolean','text','blanks'].includes(p.response?.kind)) {
        throw new Error('存在无法展示的题型，请在电脑端继续作答')
      }
    }
    return { ...item, section: s.title, parts, solutions: content.solutions }
  }))
  if (!rows.length) throw new Error('未读取到试题')
  return rows
}
export function complete(response, value) {
  if (!value) return false
  if (response.kind.endsWith('choice')) return !!value.option_ids?.length
  if (response.kind === 'boolean') return typeof value.value === 'boolean'
  if (value.asset_ids?.length) return true
  if (response.kind === 'text') return !!value.text?.trim()
  return response.blanks.every(b => value.values?.[b.blank_id]?.trim())
}
export function deadline(exam, result, now) {
  if (result.submitted || exam.exam_type === 'REVIEW') return Infinity
  if (exam.exam_type !== 'FORMAL_EXAM') {
    if (!exam.start_time || !(exam.duration > 0)) return Infinity
    const time = exam.start_time.replace(' ','T')
    const start = Date.parse(/Z$|[+-]\d\d:\d\d$/.test(time) ? time : time + '+08:00')
    if (!Number.isFinite(start)) throw new Error('无法确认作业截止时间')
    return start + exam.duration * 60000
  }
  const left = Date.parse(result.exam_ends_at) - Date.parse(result.server_now)
  if (!Number.isFinite(left)) throw new Error('无法校准考试时间，请重新读取')
  return now + left
}

export function selectHistory(records, id, results) {
  if (id) return records.find(h => String(h.id) === String(id))
  const matches = records.filter(h => results ? !!h.submit_time : h.answer_mode === 'ONLINE')
  if (matches.length > 1) throw new Error('无法确定唯一答卷，请联系老师核对')
  return matches[0]
}

export function describeAnswers(row) {
  return row.parts.filter(p => p.response).map((p,i) => {
    const v = row.conflict[p.part_id]
    let text = ''
    if (v?.option_ids) text = v.option_ids.map(id =>
      String.fromCharCode(65 + p.response.options.findIndex(o => o.option_id === id))).join('、')
    else if (typeof v?.value === 'boolean') text = v.value ? '正确' : '错误'
    else if (v?.values) text = p.response.blanks.map(b => v.values[b.blank_id] || '未填').join(' / ')
    else text = v?.text
    if (v?.asset_ids?.length) text = (text || '') + '（含图片）'
    return (p.label || '第 ' + (i+1) + ' 小问') + '　' + (text || '未答')
  }).join('\n')
}

// 每题独立串行保存。发送中继续输入只更新下一次快照，交卷等待所有在途写入。
export function writer(write) {
  const pending = new Map()
  function flush(row) {
    if (pending.has(row)) return pending.get(row)
    const task = Promise.resolve().then(async () => {
      while (row.dirty) {
        const data = row.values
        row.version = await write(row, data)
        row.dirty = row.values !== data
      }
    }).finally(() => pending.delete(row))
    pending.set(row, task)
    return task
  }
  return flush
}
