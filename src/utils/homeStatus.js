// 来源 xxw-server-front-main/src/utils/homeEntryStatus.js
export const countPendingExams = (exams = [], participatedIds = [], examType = '') => {
  const participated = new Set(participatedIds.map((id) => String(id)))
  return exams.filter((exam) => {
    const type = exam?.exam_type
    const status = exam?.status
    const id = exam?.id
    return (
      (!examType || type === examType) &&
      ['PUBLISHED', 'ONGOING'].includes(status) &&
      !participated.has(String(id))
    )
  }).length
}

export const countPendingMistakes = (mistakes = []) =>
  mistakes.filter((item) => (item?.status || 'pending') !== 'reviewed').length
