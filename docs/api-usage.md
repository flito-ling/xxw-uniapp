# 前端调用索引

由 npm run docs:sync 从源码生成。按文件和路径查询，路径占位符来自调用表达式。角色、调用顺序和异常处理见[文档导航](README.md)。

## 页面注册顺序（含条件编译的家长预览页）

- [登录](../src/pages/login/login.vue)
- [我的账号](../src/pages/index/index.vue)
- [修改本人密码](../src/pages/password/password.vue)
- [工作台](../src/pages/work/work.vue)
- [收卷与批改](../src/pages/mark/mark.vue)
- [我的答卷](../src/pages/attempt/attempt.vue)
- [答题卡回收](../src/pages/sheet/sheet.vue)
- [整卷拍照交卷](../src/pages/photo/photo.vue)
- [新希望家校](../src/pages/family/home.vue)
- [新希望家校 · 预览](../src/pages/parent/index.vue)
- [考试反馈](../src/pages/parent/feedback.vue)
- [消息中心](../src/pages/parent/inbox.vue)
- [课程与考勤](../src/pages/parent/academic.vue)
- [阶段报告](../src/pages/parent/report.vue)
- [学习资料](../src/pages/parent/library.vue)
- [家长服务](../src/pages/parent/account.vue)

## 请求

| 源码 | 方法 | 路径 | 操作权限标识（如有） |
| --- | --- | --- | --- |
| src/api/attempt.js | GET | /exam/getExamHistoryByStudent/{param} | exam:history |
| src/api/attempt.js | GET | /exam/v2/histories/{param}/answers | exam:answers |
| src/api/attempt.js | GET | /exam/v2/histories/{param}/paper | exam:answers |
| src/api/attempt.js | GET | /question-assets/{param}/content | question:read |
| src/api/attempt.js | POST | /exam/startExam | exam:take |
| src/api/attempt.js | POST | /exam/submitExam | exam:take |
| src/api/attempt.js | PUT | /exam/v2/histories/{param}/answers/{param} | exam:take |
| src/api/attendance.js | GET | /attendance/getAbsentRecord/{param} | attendance:read |
| src/api/attendance.js | GET | /attendance/getAttendanceRecordInfo/{param} | attendance:detail |
| src/api/attendance.js | POST | /attendance/checkIsAttendanceAvailable | attendance:start |
| src/api/attendance.js | POST | /attendance/getAttendanceInfo | attendance:read |
| src/api/attendance.js | POST | /attendance/startAttendance | attendance:start |
| src/api/familyReports.js | GET | /learning-reports/family | — |
| src/api/grading.js | GET | /answer-sheets/histories/{param}/pages | sheet:detail |
| src/api/grading.js | GET | /answer-sheets/histories/{param}/pages/{param}/image | sheet:detail |
| src/api/grading.js | GET | /exam/v2/{param}/grading-changes | exam:grade |
| src/api/grading.js | GET | /exam/v2/{param}/photo-roster | exam:collect |
| src/api/grading.js | POST | /exam/v2/histories/{param}/grading | exam:grade |
| src/api/grading.js | POST | /exam/v2/{param}/collection | exam:collect |
| src/api/parentPortal.js | DELETE | /family-school/feedback/{param} | — |
| src/api/parentPortal.js | DELETE | /parent/v1/bindings/{param} | — |
| src/api/parentPortal.js | GET | /family-school/feedback/{param} | — |
| src/api/parentPortal.js | GET | /parent/v1/students | — |
| src/api/parentPortal.js | GET | /parent/v1/students/{param}/feedbacks/{param} | — |
| src/api/parentPortal.js | GET | /parent/v1/students/{param}/feedbacks/{param}/file | — |
| src/api/parentPortal.js | GET | /parent/v1/students/{param}/home | — |
| src/api/parentPortal.js | POST | /family-school/invite | — |
| src/api/parentPortal.js | POST | /family-school/publish | — |
| src/api/parentPortal.js | POST | /parent/v1/bindings | — |
| src/api/parentPortal.js | POST | /parent/v1/logout | — |
| src/api/parentPortal.js | POST | /parent/v1/session | — |
| src/api/parentPortal.js | PUT | /parent/v1/students/{param}/feedbacks/{param}/receipt | — |
| src/api/parentPortal.js | PUT | /parent/v1/students/{param}/subscription | — |
| src/api/photo.js | POST | /exam/v2/{param}/photo-history | exam:collect |
| src/api/photo.js | POST | /question-assets | question:asset |
| src/api/photo.js | PUT | /exam/v2/histories/{param}/paper-images | exam:photo |
| src/api/practice.js | GET | /questions/getGradeList | question:read |
| src/api/practice.js | GET | /questions/getKnowledgePointJson/{param}/{param} | question:read |
| src/api/practice.js | GET | /questions/getKnowledgePointList | question:read |
| src/api/practice.js | GET | /questions/getSubjectList | question:read |
| src/api/practice.js | POST | /incorrectQuestion/review | mistakes:review |
| src/api/practice.js | POST | /learning/selfExercise | learning:exercise |
| src/api/practice.js | PUT | /incorrectQuestion/note | mistakes:note |
| src/api/school.js | GET | /class/getClassList | class:read |
| src/api/school.js | GET | /class/getStudentList/{param} | class:read |
| src/api/school.js | GET | /class/getTeacherList/{param} | class:read |
| src/api/school.js | GET | /course/workbench/timetable | schedule:read |
| src/api/school.js | GET | /questions/getGradeList | question:read |
| src/api/school.js | POST | /course/selectArrangedCourse | schedule:read |
| src/api/school.js | POST | /user/getStudent | user:read |
| src/api/sheet.js | GET | /answer-sheets/exams/{param}/cards | sheet:read |
| src/api/sheet.js | GET | /answer-sheets/exams/{param}/config | sheet:read |
| src/api/sheet.js | GET | /answer-sheets/exams/{param}/scans | sheet:scan |
| src/api/sheet.js | GET | /answer-sheets/pages/{param}/image | sheet:review |
| src/api/sheet.js | GET | /answer-sheets/scans/{param} | sheet:scan |
| src/api/sheet.js | POST | /answer-sheets/exams/{param}/scans | sheet:scan |
| src/api/sheet.js | POST | /answer-sheets/jobs/{param}/discard | sheet:scan |
| src/api/sheet.js | POST | /answer-sheets/jobs/{param}/retry | sheet:scan |
| src/api/sheet.js | POST | /answer-sheets/pages/{param}/discard | sheet:review |
| src/api/sheet.js | POST | /answer-sheets/scans/{param}/cards/{param}/apply | sheet:apply |
| src/api/sheet.js | POST | /answer-sheets/scans/{param}/cards/{param}/merge-preview | sheet:apply |
| src/api/sheet.js | POST | /answer-sheets/scans/{param}/files | sheet:scan |
| src/api/sheet.js | PUT | /answer-sheets/pages/{param}/review | sheet:review |
| src/api/study.js | DELETE | /collections/cancelCollecting | collection:delete |
| src/api/study.js | GET | /answer-sheets/exams/{param}/config | sheet:read |
| src/api/study.js | GET | /collections/getCollectionList/{param} | collection:read |
| src/api/study.js | GET | /exam/getExamHistoryByStudent/{param} | exam:history |
| src/api/study.js | GET | /exam/getExamList/student/{param} | exam:read |
| src/api/study.js | GET | /exam/hasParticipatedExam/{param} | exam:read |
| src/api/study.js | GET | /exam/v2/histories/{param}/answers | exam:answers |
| src/api/study.js | GET | /exam/v2/histories/{param}/paper | exam:answers |
| src/api/study.js | GET | /incorrectQuestion/getIncorrectQuestionByStudent/{param} | mistakes:read |
| src/api/study.js | GET | /incorrectQuestion/note | mistakes:note |
| src/api/study.js | POST | /collections/collectQuestion | collection:create |
| src/api/study.js | POST | /questions/findQuestionById | question:read |
| src/api/teaching.js | GET | /attendance/getAbsentRecord/{param} | attendance:read |
| src/api/teaching.js | GET | /exam/getExamHistoryByStaff/{param} | exam:history |
| src/api/teaching.js | GET | /exam/getExamList/staff/{param} | exam:read |
| src/api/teaching.js | GET | /exam/{param}/unsubmitted-students | exam:read |
| src/api/teaching.js | GET | /user/getStaffList | user:read |
| src/api/teaching.js | GET | /user/getStudentFollowUpRecord/{param} | user:read |
| src/api/teaching.js | POST | /analysis/teacher/classes | analysis:classes |
| src/api/teaching.js | POST | /analysis/teacher/students | analysis:students |
| src/api/teaching.js | POST | /attendance/crossClassMakeup | attendance:makeup |
| src/api/teaching.js | POST | /exam/publishExam | exam:publish |
| src/api/teaching.js | POST | /user/uploadStudentFollowUpRecord | user:follow |
| src/api/user.js | GET | /user/me | — |
| src/api/user.js | POST | /user/changePassword | — |
| src/api/user.js | POST | /user/login | — |
