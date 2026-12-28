import test from 'node:test'
import assert from 'node:assert/strict'
import { createFamily, filterFiles } from '../src/pages/parent/family.js'
import { lessons, samplePackage } from '../src/pages/parent/preview.js'

test('家长预览：阅读、回执分离，重复确认不覆盖', () => {
  const f = createFamily()
  const id = f.exams.value[0].id
  assert.equal(f.unread.value, 6)
  assert.equal(f.confirm(id, '已确认'), false)
  f.mark('feedback', id)
  f.mark('feedback', id)
  assert.equal(f.unread.value, 5)
  assert.equal(f.unreadExams.value, 0)
  assert.equal(f.receipt(id), undefined)
  assert.equal(f.confirm(id, '希望沟通'), true)
  assert.equal(f.confirm(id, '已确认'), false)
  assert.equal(f.receipt(id), '希望沟通')
})

test('家长预览：切换孩子时消息与学习记录隔离，单绑定拒绝越界选择', () => {
  const f = createFamily()
  const [a,b] = f.roster.value
  f.mark('lesson','29')
  f.select(b.id)
  assert.equal(f.seen('lesson','29'), false)
  assert.equal(f.unread.value, 4)
  for (const ref of [f.exams,f.materials,f.summaries]) assert.deepEqual(ref.value, [])
  f.select(a.id)
  assert.equal(f.seen('lesson','29'), true)
  f.reset(true)
  f.select(b.id)
  assert.equal(f.child.value.id, a.id)
  assert.equal(f.unread.value, 6)
})

test('家长预览：附件、报告、学科与月份组合筛选', () => {
  const f = createFamily()
  const rows = f.materials.value
  const ids = new Set(rows.map(r => r.id))
  for (const e of f.exams.value) for (const id of e.files) assert.ok(ids.has(id))
  for (const r of f.summaries.value) {
    assert.ok(ids.has(r.file) && ids.has(r.practice))
    assert.ok(f.exams.value.some(e => e.id === r.feedback))
  }
  assert.equal(filterFiles(rows, 0, '练习', '11月').length, 1)
  assert.equal(filterFiles(rows, 1, '试卷', '12月').length, 0)
  assert.equal(filterFiles(rows, null, '报告', '').length, 2)
})

test('家长预览：课时流水逐条可核对，关联课节及学科一致', () => {
  for (const child of createFamily().roster.value) {
    for (const subject of [0,1]) {
      const pack = samplePackage(child, subject)
      let balance = pack.opening
      for (const row of [...pack.rows].reverse()) {
        assert.equal(lessons.find(x => x.id === row.lesson)?.subject, subject)
        balance += row.delta
        assert.equal(row.balance, balance)
      }
      assert.equal(balance, child.balances[subject])
      assert.equal(pack.remaining + pack.used, pack.total)
    }
  }
})
