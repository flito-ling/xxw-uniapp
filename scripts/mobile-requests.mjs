import { parse } from '@babel/parser'
import fs from 'node:fs'

function walk(node, visit) {
  if (!node?.type) return
  visit(node)
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(child => walk(child, visit))
    else if (value?.type) walk(value, visit)
  }
}

export function requests(source, file) {
  const tree = parse(source, { sourceType: 'module' })
  const result = []
  const paths = new Map()
  function url(node) {
    if (node?.type === 'StringLiteral') return node.value
    if (node?.type === 'TemplateLiteral') return node.quasis.map(q => q.value.cooked).join('{param}')
    if (node?.type === 'BinaryExpression' && node.operator === '+') return url(node.left) + url(node.right)
    if (node?.type === 'Identifier' && paths.has(node.name)) return paths.get(node.name)
    return '{param}'
  }
  walk(tree, node => {
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && url(node.init).startsWith('/')) {
      paths.set(node.id.name, url(node.init))
    }
    if (node.type !== 'CallExpression') return
    const fn = node.callee
    const context = fn.object?.name === 'ctx' && fn.property?.name === 'call'
    if (!context && fn.name !== 'request') return
    const args = node.arguments
    const route = url(args[context ? 1 : 0]).split('?')[0]
    const options = args[1]
    const methodNode = context ? args[3] : options?.properties?.find(p => (p.key?.name ?? p.key?.value) === 'method')?.value
    const method = methodNode ? methodNode.value?.toUpperCase() :
      context && args[2] && args[2].name !== 'undefined' ? 'POST' : 'GET'
    if (!route.startsWith('/') || !method || (!context && options &&
        (options.type !== 'ObjectExpression' || options.properties.some(p => p.type === 'SpreadElement')))) {
      throw Error(file + ':' + node.loc.start.line + ' 无法确认请求方法或路径')
    }
    result.push({ method, path: route, source: file, operation: context ? args[0].value : '' })
  })
  return result
}

export function collect() {
  const files = fs.readdirSync('src/api', { recursive: true }).filter(f => f.endsWith('.js'))
  return files.flatMap(f => {
    const file = 'src/api/' + f.replaceAll('\\', '/')
    return requests(fs.readFileSync(file, 'utf8'), file)
  })
}
