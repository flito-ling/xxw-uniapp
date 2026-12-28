import test from 'node:test'
import assert from 'node:assert/strict'
import {familyReportsEnabled,familyReports} from '../src/api/familyReports.js'

test('未开启报告时无需会话，不发请求',async()=>{
  assert.equal(familyReportsEnabled,false)
  assert.deepEqual(await familyReports(),[])
})
