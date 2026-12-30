import { collect } from './mobile-requests.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const write = process.argv.includes('--write')
const local = process.argv.includes('--offline')
const workspace = path.basename(path.resolve('..')) === 'xxw-uniapp' ? '../..' : '..'
function findContract() {
  if (local) return
  if (process.env.XXW_OPENAPI) return process.env.XXW_OPENAPI
  const candidates = ['xxw-backend', 'backend']
    .map(name => path.join(workspace, 'XINXIWANG-develop', name))
    .filter(dir => fs.existsSync(path.join(dir, 'scripts/openapi.mjs')) || fs.existsSync(path.join(dir, 'docs/openapi.json')))
  if (candidates.length > 1) throw Error('发现多个后端，请用 XXW_OPENAPI 指定契约文件')
  if (candidates.length) return path.join(candidates[0], 'docs/openapi.json')
  console.warn('未找到相邻后端，仅检查本地路由快照')
}
const specFile = findContract()
const live = Boolean(specFile)
const snapshot = 'scripts/docs-routes.txt'
const read = file => fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
const normalize = url => url
  // ExamService#getExamList dispatches by the staff/student path segment.
  .replace(/^\/exam\/getExamList\/(?:student|staff)\//, '/exam/getExamList/{role}/')
  .replace(/\{[^}]+\}|(?<=\/)\d+(?=\/|$)/g, '{}')
const saved = fs.existsSync(snapshot) ? new Map(read(snapshot).trim().split('\n').map(row => row.split('\t'))) : new Map()
const index = live && path.join(path.dirname(specFile), 'business-index.md')
const codes = live ? new Map() : saved
if (live) {
  if (!fs.existsSync(specFile) || !fs.existsSync(index)) {
    throw Error('后端契约不完整，请先生成 openapi.json 和 business-index.md 或检查 XXW_OPENAPI 路径 ' + specFile)
  }
  for (const line of read(index).split('\n')) {
    const match = line.match(/^\| ((?:GET|POST|PUT|PATCH|DELETE) \/\S+) \| .*? \| (\S+)/)
    if (match) codes.set(normalize(match[1]), match[2] === '未单列' ? '—' : match[2])
  }
}
const routes = live ? fromOpenAPI(JSON.parse(read(specFile))) : new Set(saved.keys())
for (const key of routes) {
  if (!codes.get(key)) throw Error('缺少操作码基线，请同步后端 business-index.md ' + key)
}
function fromOpenAPI(spec) {
  const routes = new Set(Object.entries(spec.paths).flatMap(([url, methods]) =>
    Object.keys(methods).map(method => method.toUpperCase() + ' ' + normalize(url))))
  for (const [url, methods] of Object.entries(spec.paths)) {
    for (const [verb, op] of Object.entries(methods)) {
      for (const p of op.parameters ?? []) {
        if (p.in !== 'path') continue
        for (const value of p.schema?.enum ?? []) {
          const key = verb.toUpperCase() + ' ' + normalize(url.replace('{' + p.name + '}', value))
          routes.add(key)
          codes.set(key, codes.get(verb.toUpperCase() + ' ' + normalize(url)))
        }
      }
    }
  }
  return routes
}

const repos = [process.cwd()]
let files = 0, links = 0, calls = 0, errors = 0
for (const root of repos) {
  const docs = path.join(root, 'docs')
  const paths = fs.readdirSync(docs, { recursive: true }).map(f => 'docs/' + f.replaceAll('\\','/'))
  paths.push('AGENTS.md', 'README.md', '总提示词.md')
  for (const rel of paths.sort()) {
    const file = path.join(root, rel)
    if (rel === 'docs/api-usage.md') continue
    if (!rel.endsWith('.md') || !fs.existsSync(file)) continue
    files++
    const history = /^(docs\/(功能文档|特性设计|版本升级)\/|docs\/.*(regression-report-|current-verification|migration-field-audit|500-load|frontend-upgrade-current))/.test(rel)
    const lines = read(file).split('\n')
    let fence = false, proposal = false
    for (const [i, line] of lines.entries()) {
      const report = reason => {
        errors++
        console.error(path.basename(root)+'/'+rel+':'+(i+1)+' '+reason)
      }
      if (/^\s*(?:~~~|\x60\x60\x60)/.test(line)) { fence = !fence; continue }
      if (fence) continue
      for (const [, target] of line.matchAll(/\]\(([^)]+)\)/g)) {
        const local = target.split('#')[0].trim()
        if (!local || /^(?:[a-z]+:|\/|<|[#$])/i.test(local)) continue
        links++
        if (!fs.existsSync(path.resolve(path.dirname(file), decodeURIComponent(local)))) report('link '+local)
      }
      if (rel.endsWith('家长端后端API对接文档.md') && /^## 2\./.test(line)) proposal = true
      if (history || proposal || rel.endsWith('开发计划.md')) continue
      if (/(?:\/user\/me|\bme\.)[^。\n]{0,70}data\s*=\s*null/i.test(line)) report('旧版 me 响应')
      if (/可修改任意角色的账号|任意已存在账号，包括 ROOT/.test(line)) report('核实重置密码目标范围')
      const text = line.replaceAll('\\|', '|').replace(/\{(\w+):[\w|]+\}/g, '{$1}')
      for (const [,methods,url] of text.matchAll(/\b((?:GET|POST|PUT|DELETE|PATCH)(?:\s*\/\s*(?:GET|POST|PUT|DELETE|PATCH))*)(?:\s*\|\s*|\s+)\x60?(\/[a-zA-Z0-9_./{}-]+)/g)) {
        if (url === '/chat/completions' && line.includes('DeepSeekImportClient')) continue
        for (const method of methods.split(/\s*\/\s*/)) {
          const key = method+' '+normalize(url)
          calls++
          if (!routes.has(key)) report(key)
        }
      }
    }
  }
}

const output = 'docs/api-usage.md'
const requests = collect()
if (!requests.length) throw Error('未识别到前端请求')
const rows = requests.map(({source, method, path: url, operation}) => {
  const key = method + ' ' + normalize(url)
  if (!routes.has(key)) {
    errors++
    console.error(source, '接口不存在', key)
  }
  if (routes.has(key) && (operation || '—') !== codes.get(key)) {
    console.error(source, key, '操作码不匹配', operation, codes.get(key))
    errors++
  }
  return '| ' + source + ' | ' + method + ' | ' + url + ' | ' + codes.get(key) + ' |'
}).sort()
function pagesFor(preview) {
  // Each build branch has its own comma-separated list.
  let active = true
  const json = read('src/pages.json').split('\n').filter(line => {
    const directive = line.trim()
    if (directive === '// #ifdef PARENT_PREVIEW') active = preview
    else if (directive === '// #ifndef PARENT_PREVIEW') active = !preview
    else if (directive === '// #endif') active = true
    else if (directive.startsWith('// #')) throw Error('未识别的页面编译条件 ' + directive)
    return active && !directive.startsWith('//')
  }).join('\n')
  return JSON.parse(json).pages
}
const pages = [...pagesFor(false), ...pagesFor(true)]
const pageLinks = pages.map(page => {
  const file = 'src/' + page.path + '.vue'
  if (!fs.existsSync(file)) throw Error('页面不存在 ' + file)
  return '- [' + (page.style?.navigationBarTitleText || page.path) + '](../' + file + ')'
})
const document = [
  '# 前端调用索引', '',
  '由 npm run docs:sync 从源码生成。按文件和路径查询，路径占位符来自调用表达式。角色、调用顺序和异常处理见[文档导航](README.md)。', '',
  '## 页面注册顺序（含条件编译的家长预览页）', '', ...pageLinks, '', '## 请求', '',
  '| 源码 | 方法 | 路径 | 操作权限标识（如有） |',
  '| --- | --- | --- | --- |', ...rows, ''
].join('\n')
function sync(file, content) {
  if (fs.existsSync(file) && read(file) === content) return
  if (write && !errors) fs.writeFileSync(file, content)
  else {
    console.error(file, '需要同步，请运行 npm run docs:sync 并复核差异')
    errors++
  }
}
if (live) sync(snapshot, [...routes].sort().map(key => key + '\t' + codes.get(key)).join('\n') + '\n')
sync(output, document)
console.log({ contract: live ? specFile : snapshot, files, links, calls, requests: rows.length, errors })
if (errors) process.exitCode = 1
