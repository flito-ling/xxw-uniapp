# 前端调用索引

由 npm run docs:sync 从源码生成。按文件和路径查询，路径占位符来自调用表达式。角色、调用顺序和异常处理见[文档导航](README.md)。

## 页面注册顺序（含条件编译的家长预览页）

- [登录](../src/pages/login/login.vue)
- [我的账号](../src/pages/index/index.vue)
- [工作台](../src/pages/work/work.vue)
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
| src/api/attendance.js | GET | /attendance/getAttendanceRecordInfo/{param} | attendance:detail |
| src/api/attendance.js | POST | /attendance/checkIsAttendanceAvailable | attendance:start |
| src/api/attendance.js | POST | /attendance/getAttendanceInfo | attendance:read |
| src/api/attendance.js | POST | /attendance/startAttendance | attendance:start |
| src/api/familyReports.js | GET | /learning-reports/family | — |
| src/api/school.js | GET | /class/getClassList | class:read |
| src/api/school.js | GET | /class/getStudentList/{param} | class:read |
| src/api/school.js | GET | /class/getTeacherList/{param} | class:read |
| src/api/school.js | GET | /course/workbench/timetable | schedule:read |
| src/api/school.js | GET | /questions/getGradeList | question:read |
| src/api/school.js | POST | /course/selectArrangedCourse | schedule:read |
| src/api/school.js | POST | /user/getStudent | user:read |
| src/api/study.js | DELETE | /collections/cancelCollecting | collection:delete |
| src/api/study.js | GET | /answer-sheets/exams/{param}/config | sheet:read |
| src/api/study.js | GET | /collections/getCollectionList/{param} | collection:read |
| src/api/study.js | GET | /exam/getExamHistoryByStudent/{param} | exam:history |
| src/api/study.js | GET | /exam/getExamList/student/{param} | exam:read |
| src/api/study.js | GET | /exam/hasParticipatedExam/{param} | exam:read |
| src/api/study.js | GET | /exam/v2/histories/{param}/answers | exam:answers |
| src/api/study.js | GET | /exam/v2/histories/{param}/paper | exam:answers |
| src/api/study.js | GET | /incorrectQuestion/getIncorrectQuestionByStudent/{param} | mistakes:read |
| src/api/study.js | POST | /collections/collectQuestion | collection:create |
| src/api/study.js | POST | /questions/findQuestionById | question:read |
| src/api/user.js | GET | /user/me | — |
| src/api/user.js | POST | /user/login | — |
