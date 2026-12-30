import katex from 'katex'

// 只生成固定标签。题干和选项不作为 HTML 或远程地址插入。
const escape = text => String(text ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function inline(node) {
  if (node.type === 'math') {
    return katex.renderToString(node.latex, { output: 'html', trust: false, maxExpand: 1000,
      maxSize: 20, displayMode: !!node.display, throwOnError: true })
  }
  const tags = { bold:'strong', italic:'em', underline:'u', subscript:'sub', superscript:'sup' }
  return (node.marks || []).reduce((html,mark) => Object.hasOwn(tags,mark)
    ? '<'+tags[mark]+'>'+html+'</'+tags[mark]+'>' : html, escape(node.text))
}
export function renderBlocks(blocks, images) {
  return (blocks || []).map(b => {
    if (b.type === 'paragraph') return '<div>' + b.inlines.map(inline).join('') + '</div>'
    if (b.type === 'math') return inline(b)
    if (b.type === 'columns') return b.columns.map(c => renderBlocks(c.blocks,images)).join('<br>')
    if (b.type === 'image') return '<img style="max-width:100%;height:auto" src="' +
      images[b.asset_id] + '">' + renderBlocks(b.caption,images)
    if (b.type === 'table') return '<table style="border-collapse:collapse">' + b.rows.map(r =>
      '<tr>' + r.cells.map(c => '<td style="padding:6px;border:1px solid #9db2ca" colspan="' +
        (Number(c.colspan)||1) + '" rowspan="' + (Number(c.rowspan)||1) + '">' +
        renderBlocks(c.blocks,images) + '</td>').join('') + '</tr>').join('') + '</table>'
    throw new Error('不支持的题面内容')
  }).join('')
}
export function assetIds(node, ids = new Set()) {
  if (node && typeof node === 'object') {
    if (node.asset_id) ids.add(node.asset_id)
    for (const value of Object.values(node)) assetIds(value,ids)
  }
  return [...ids]
}
