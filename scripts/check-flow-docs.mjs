// CI runs from the repository root. Compare the PR head against its merge base.
import { execFileSync } from 'node:child_process'
const base = process.env.DOCS_BASE
const head = process.env.DOCS_HEAD || 'HEAD'
const topics = [
  [/^(user|session|login|request|work)\./i, /业务流程/, '登录与工作台'],
  [/^(school|calendar|WeekSchedule|ClassList)\./i, /业务流程/, '课表和班级'],
  [/^attendance\./i, /业务流程/, '课堂考勤'],
  [/^(study|StudyList)\./i, /业务流程/, '学生学习与家长报告'],
  [/^FamilyReports\./i, /家长端后端API对接文档|业务流程/, '家长查询']
]
if (!base || /^0+$/.test(base)) {
  console.log('首次推送或无比较基线，跳过变更范围检查')
} else {
  if (![base, head].every(x => x === 'HEAD' || /^[a-f0-9]{40}$/i.test(x))) throw Error('无效的比较基线')
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' })
  const start = process.env.GITHUB_EVENT_NAME === 'pull_request' ? git('merge-base', base, head).trim() : base
  const changed = filter => git('diff','--name-only','-z','--no-renames','--diff-filter='+filter,start,head).split('\0')
  const business = changed('ACDMT').filter(file => /^src\/.*\.(vue|[cm]?[jt]sx?|json)$/.test(file))
  const docs = changed('ACM').filter(file => /^docs\/.*\.md$/i.test(file) &&
    !/\/(api-index|api-usage|business-index|business-map|README)\.md$/i.test(file) &&
    !/^docs\/(特性设计|版本升级|功能文档)\//.test(file))
  const guide = 'docs/业务流程.md'
  const sections = ref => git('show',ref+':'+guide).split(/^## /m)
  const before = docs.includes(guide) && !changed('A').includes(guide) ? sections(start) : []
  const after = docs.includes(guide) ? sections(head) : []
  function relevant(label) {
    const matches = s => s.startsWith(label+'\n') || s.startsWith('写入权限与失败处理\n') ||
      (label === '家长查询' && s.startsWith('学生学习与家长报告\n'))
    return JSON.stringify(before.filter(matches)) !== JSON.stringify(after.filter(matches))
  }
  const missing = new Set()
  for (const file of business) {
    const topic = topics.find(([pattern]) => pattern.test(file.split('/').pop()))
    if (!topic) {
      if (!docs.length) missing.add(file)
      continue
    }
    const [, match, label] = topic
    if (!docs.some(doc => match.test(doc.split('/').pop()) && (doc !== guide || relevant(label)))) missing.add(label)
  }
  if (missing.size && !/^Docs-reviewed:[ \t]+\S.+$/im.test(git('log','-1','--format=%B',head))) {
    console.error('请同步对应专题。无行为变化时在最新提交正文以 Docs-reviewed: 说明核对依据。', [...missing])
    process.exitCode = 1
  }
}
