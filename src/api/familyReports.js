import { request } from '../utils/request.js'

export const familyReportsEnabled = import.meta.env?.VITE_LEARNING_REPORTS === 'true'

export async function familyReports() {
  if (!familyReportsEnabled) return []
  const { data } = await request('/learning-reports/family')
  if (!Array.isArray(data)) throw new Error('报告列表格式异常')
  return data.filter(row => row?.published && row.report && Array.isArray(row.report.fields))
}
