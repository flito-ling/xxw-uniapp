# 家长端微信小程序 · 接口与试用验收

普通构建使用 src/pages/family/home.vue 和 src/api/parentPortal.js，具体路径见[调用索引](api-usage.md)。独立预览 src/pages/parent/ 和[原型](parent-prototype.html)只含示例。下文“已有接口与缺口”及后续提案保留为设计记录，现行实现以本节为准。

### 微信家长入口（普通微信生产包默认开启）

家长页只有在绑定列表成功返回且为空时才引导首次绑定。已有绑定时，首页数据读取成功后才展示四个栏目。在“我的”中可绑定其他孩子、联系学校及解除当前绑定。加载失败提供重新加载，保留刷新和退出。切换孩子后选项与当前绑定保持一致，反馈和未读数随之更新。详见[师生家长界面巡检](师生家长界面巡检.md)。

仅在普通微信包未登录时的登录页展示家长微信登录入口。已登录的学校账号页不展示该入口。管理员和教务也不加载旧的家长报告组件。校方办理邀请仍从班级学生资料进入。

1. 先确认目标后端已完成家长端十表核验并配置 parent.portal.enabled、appid、secret。普通微信包由 .env.production 中的 VITE_MP_PARENT_PORTAL=true 开启，使用 npm run build:mp-weixin 构建。显式设置 VITE_PARENT_PORTAL 时优先使用该值，设置为 false 重新构建可关闭入口。独立预览包不可用于试用。H5 仍需单独开启校方操作。
2. 管理员或教务在「班级详情」选择学生，点「查看资料」→「签发家长邀请码」。在资料卡内核对学生姓名、账号及监护人身份，点「确认签发」才向 POST /family-school/invite 提交 student_id，取消不发码。成功后当场显示 24 位一次性邀请码，15 分钟内有效。关闭或切换面板会清除显示的明文，提交结果未知时先联系管理员核对，系统不会自动重试。每位监护人需独立领取。微信登录用临时凭证换取 8 小时家长会话，只在页面内存使用。核对脱敏姓名后确认。切换孩子先清空旧资料，后台恢复重新读取绑定。解绑后旧链接失效。
3. 教师在作业与考试中选择本人创建的正式教学考试和已批改答卷，确认成绩可见、当前任教关系及学生归属。一次发布一份反馈，可附一个 1 MiB 以内 PDF、PNG 或 JPEG。写入超时先回读，撤回后不能重发。已自行保存的文件无法远程收回。
4. 首页和消息共用反馈列表。进入详情标记已读，确认与希望沟通只能选一次，教师按当前绑定查看。订阅下一次提醒需配置后端 parent.portal.template 及 parent.portal.field，用户拒绝不影响站内消息。提醒只携带绑定和反馈标识，重新登录核权。电话和工作微信只取班级授权联系人。
5. 学习页展示随反馈发布的成绩、满分、最近 30 条作业、最多 30 份已发布报告及附件。报告由 learning.reports.enabled 控制。首页按在读班级展示未来七天排课、最近 60 条登记考勤，课时取学校导入的 parent_ledger。未同步单独提示，零余额照常显示。联系学校依赖 parent_contact。

### 试用前检查

- 家长点击微信登录时，若未取得微信临时凭证或等待期间离开页面，不请求后端。POST /parent/v1/session 首次登录收到 HTTP 或业务码 401 时提示微信登录失败，手动重试重新获取临时码。取得会话后访问绑定列表等接口遇到 401，才清空会话并提示登录失效。详见 tests/portal.test.mjs。
- 运行 npm run check:parent-release 检查普通微信产物。核对学校微信 AppID、HTTPS 请求域名及控制台配置。附件通过同一接口以 Base64 返回，无独立文件域名。微信密钥仅注入后端。
- 用一个班验证双方登录、拒订与实际投递、双监护人回执、撤回、解绑、跨孩子、流水对账。在 iOS 和 Android 测试弱网、大字体、文件保存、会话过期和后台恢复。自动化测试仅用模拟微信和独立 H2 数据。

### 学习报告查询（默认关闭）

普通构建仅在 `VITE_LEARNING_REPORTS=true` 时加载账号页的 FamilyReports。登录并核对当前身份后，仅当前选中身份为教师或访客时通过 `src/api/familyReports.js` 发起带 Bearer 的 GET `/learning-reports/family`，无参数，不接受客户端指定孩子。服务开关 learning.reports.enabled 独立，服务端要求已认证且无学生角色。页面选中身份不改变请求权限，详见[工作台说明](业务流程.md)。后端 `LearningReportsController#family` 按当前登录账号关联 report_guardian，只读已发布快照。无绑定或无发布返回空列表，不显示入口。登录仍要求存在未删除的人员档案，仅配置账号角色和绑定无法登录。学校需另行核验绑定，当前无自助绑定流程。

成功为 Result 的 data 数组，含字符串 id、published 及 report。按发布时间倒序列出绑定孩子，详情展示 child、teacher、classroom、subject、period、label、kind（EXAM、STAGE、YEAR）、facts 字符串列表和 fields 的 title、body。仅本页内存展示，H5 下载文本、微信端调用文件分享。401 按原会话流程退出，403 隐藏入口，切换账号或组件卸载后丢弃旧请求，网络异常提示刷新。无写入和自动重试。验证见 tests/familyReports.test.mjs、后端 LearningReportsTest。预览包与真实查询分离。

## 1. 当前接口与缺口

Java 位置相对 `backend/src/main/java/org/xxwschool`，Web 位置相对 `xxw-server-front-main/src`。核对依据为当前源代码，部署环境未验证。现有服务中的学生账号、数据库学生 ID、家长绑定关系是三个不同概念。

| 能力 | 现有实现与调用依据 | 对家长端的限制 |
|---|---|---|
| 账号会话 | `UserController#login/me`，手机端及 Web 的 `api/user.js`。POST /user/login 的字符串 username、password 放 JSON，令牌在 message。GET /user/me 的 data 含 account、roles，顶层有 permissions | 现有移动端角色未含家长。缺微信会话、邀请、绑定和解绑。禁止用学生凭据模拟家长 |
| 档案与老师 | `UserController#getStudent/getStaffList`，Web `api/user.js`。POST /user/getStudent 按整数 id、字符串 account 等筛选，GET /user/getStaffList 无参数 | 内部师管范围，缺绑定学生精简档案与授权公开联系方式 |
| 家长反馈 | Web `composables/useStudent.js` → `api/user.js`，`UserController#uploadStudentFollowUpRecord/getStudentFollowUpRecord` → `UserService` → `UserMapper.xml`。POST /user/uploadStudentFollowUpRecord 用 StudentFollowUpDTO，GET /user/getStudentFollowUpRecord/{studentId} 使用整数路径参数 | 教职工内部跟进记录仅有学生、联系对象、方法、内容与图片等。ContactPerson.PARENT 不表示授权。缺逐考发布、撤回、家长回执、消息、资料库 |
| 个人学情 | Web `composables/useLearningAnalysis.js` → `api/analysis.js`；POST /analysis/teacher/students，`TeacherAnalysisController#students` → `LearningAnalysisService#analyze`、`LearningAnalysisRepository`。LearningAnalysisFilter 中 student 为字符串，subjectId、examId 为整数，from、to 为 LocalDateTime | 现有分析可参考。家长只取绑定学生已公开结果，保留答题卡回收期限、阅卷及发布限制。缺阶段报告发布和查阅 |
| 课表与考勤 | Web `api/workbench.js` 和 `api/attendance.js`、手机端 `src/api/attendance.js`。GET /course/workbench/personal-timetable，start、end 为 LocalDate，`WorkbenchController#personalTimetable` 取当前师生账号，`WorkbenchResources#loadTimetable` 约束日期和范围。GET /attendance/getAbsentRecord/{student}，字符串账号，`AttendanceController` → `AttendanceService#getAbsentRecordByStudent` | 家长不能直接代入孩子账号。缺家长可见的实际课节、个人考勤与补课关联。考勤不能推算课时余额 |
| 文件与课时 | Web `components/structured/SheetDownload.vue` → `api/answerSheets.js`，`structured/SheetReportController` 的 /answer-sheets/exams/{exam}/exports 系列为答题卡导出任务 | 教师批量文件不能交给家长。缺单人资料授权、课时账户及流水。外部台账来源待教务确认 |

统一返回、权限和命名参考 `result/Result.java`、`result/ResultCode.java`、`config/JacksonConfig.java`、`config/WebSecurityConfig.java`、`filter/JwtAuthenticationFilter.java`。上表 DTO 名为 Java 属性名，实际新 JSON 建议按下文 snake_case。

## 2. 待确认的公共契约

- 基础路径 **`/parent/v1`**。表内路径均追加到该前缀。除登录与公开咨询外，使用 `Authorization: Bearer <token>`。服务端根据令牌解析家长和学校，禁止信任客户端的 parent_id、角色或任意账号。
- `S` 代表 `/students/{student_id}`。所有 ID 均为不透明字符串，含路径、JSON、嵌套引用，禁止 JS 数值转换。错误或跨校、非绑定的关联 ID 不得透露资源存在性。每次请求重新校验绑定有效性、资源归属、发布范围和版本。
- 日期 YYYY-MM-DD，时间 RFC 3339 带时区。周、月按校区时区，日期筛选 start、end 均含当天。课程时长、课时数量建议十进制字符串，金额不在本期。成绩、百分比为 number，百分比 0–100。空值 null 表示未公开或不可用，不得用 0 占位。
- JSON 请求体采用 application/json。列表通用查询 cursor?、limit?（建议默认 20，上限 100），响应 data 为 `{items:[],next_cursor:string|null}`。以业务时间和唯一 ID 稳定排序，消息、反馈、流水、资料倒序，课表按时间升序。下表 `[]` 表示数组，`?` 表示可选。GET 参数在 query，其余参数在 JSON，花括号为路径参数。
- 建议正常响应为 HTTP 200 与数字 code=200，保留 message、data、permissions。写请求携带 Idempotency-Key。重复相同请求返回第一次结果，键相同但参数变化返回 409。超时先读状态，禁止自动重复发送通知。读标记支持幂等 PUT。
- 失败兼容 HTTP 状态及 JSON 业务码。400 参数或邀请无效、401 会话失效、403 没有家长权限、404 不可见或已撤回、409 版本或绑定冲突、429 频率限制、500 服务异常。二进制文件成功响应除外。错误 message 可展示，不返回身份凭据或堆栈。
- 家长确认按 `家长 + 学生 + 反馈 ID + 版本` 唯一。已读和确认独立。两位家长各自记录，不共用已读。切换学生后取消/丢弃旧请求，解绑后失效所有关联入口。返回公开数据时使用字段白名单，避免整表实体序列化。

## 3. 身份与家庭管理（第一批）

| 方法及路径 | 输入 | 成功 data |
|---|---|---|
| POST /sessions/wechat | code:string，一次性登录凭证 | access_token:string、expires_at、bound:boolean。未绑定仅允许核验邀请、查询本人绑定及咨询 |
| GET /contacts/public | 无 | school_name、office_phone、service_hours，仅公开咨询 |
| POST /invitations/verify | invitation_token:string、guardian_proof:string，监护人核验凭证来源待定 | verification_id、masked_name、grade、campus、expires_at。不得提前返回详细档案 |
| POST /bindings | verification_id | binding_id、student_id。一次性消费，与当前家长绑定，重放不可绑定其他人 |
| GET /students | 无，非分页 | items:[{binding_id,student_id,name,grade,class_name,campus,unread_count}] |
| DELETE /bindings/{binding_id} | 仅本人，二次确认后提交 | revoked_at。同步撤销该家长的文件访问，不影响另一家长 |
| GET S/profile | 无 | student_id、name、grade、class_name、campus、courses:[{subject_id,subject_name,teacher_id,teacher_name}] |
| GET S/contacts | teacher_id? 或 subject_id? | teachers:[{teacher_id,name,subject_name,work_wechat?,work_phone?}]、office:{name,phone,service_hours} |

首登建议由学校核验身份并发放限时邀请。微信反馈卡片只带不透明目标引用，不能当作绑定证明。未登录先恢复会话，授权通过才展示目标。卡片被转发时，未授权人看不到学生、成绩和文件名。

## 4. 首页、通知、考试反馈（第一批）

| 方法及路径 | 输入 | 成功 data |
|---|---|---|
| GET S/home | 无 | as_of、unread_count、unread_feedback_count、latest_feedback?、next_lesson?、packages[]、latest_reports[]、notice?。可选聚合，摘要与详情共用 ID。部分数据不可用时明确标记 unavailable_sections[] |
| GET S/messages | category?=LEARNING/ACADEMIC，unread_only?:boolean，分页 | 每项 message_id、title、category、created_at、read_at?、target:{type,id,version?}。另带筛选前 unread_count |
| PUT S/messages/{message_id}/read | 无 | read_at、unread_count。目标详情成功显示后再调用，反馈消息由反馈已读接口同步处理 |
| GET S/notices/{notice_id} | 无 | notice_id、title、body、publisher、published_at、campus |
| GET S/feedbacks | subject_id?、unread_only?、分页 | 每项 feedback_id、version:int、exam_id、title、subject_id、subject_name、exam_date、teacher_id、teacher_name、summary、file_count:int、published_at、read_at?、receipt? |
| GET S/feedbacks/{feedback_id} | version? | 摘要字段加 score?、max_score?、comparable_previous_score?、comment、strengths:string[]、weaknesses:string[]、practice、family_advice、files:File[]、report_id?。无可比成绩不显示升降 |
| PUT S/feedbacks/{feedback_id}/read | version:int | read_at、unread_feedback_count、unread_count。仅当详情成功呈现，原子同步本版本相关消息 |
| PUT S/feedbacks/{feedback_id}/receipt | version:int、action=ACKNOWLEDGED/REQUEST_CONTACT | receipt:{action,submitted_at}。首次提交前确认，重复同值幂等，已提交不同值或旧版本 409 |

目标类型建议 FEEDBACK、REPORT、LESSON、PACKAGE、NOTICE。客户端只接受白名单映射，不执行任意 URL。消息按 message_id 标记，避免多个不同通知指向一个课节时一起误读。已读回执不代表已联系，REQUEST_CONTACT 由老师跟进，保留原微信会话。更正发布提升版本，新版本重新未读，历史回执留作审计。撤回后列表和文件同步不可见。

### 联调样例（仅示意）

```http
GET /parent/v1/students/st_01/feedbacks/fb_03
Authorization: Bearer <token>
```

```json
{
  "code": 200, "message": "SUCCESS", "permissions": [],
  "data": {
    "feedback_id":"fb_03", "version":2, "exam_id":"ex_03", "title":"第三单元测试",
    "subject_id":"math", "subject_name":"数学", "exam_date":"2026-12-26",
    "teacher_id":"t_1", "teacher_name":"陈老师", "summary":"分数运算扎实",
    "published_at":"2026-12-26T19:00:00+08:00", "read_at":null, "receipt":null,
    "score":92, "max_score":100, "comparable_previous_score":86,
    "comment":"分数运算扎实，注意单位的变化。", "strengths":["分数运算"],
    "weaknesses":["应用题"], "practice":"画线段图", "family_advice":"请孩子讲解错题",
    "file_count":1, "files":[{"file_id":"f_1","name":"讲评.pdf","kind":"PAPER","mime":"application/pdf","size_bytes":20480}],
    "report_id":"r_12"
  }
}
```

```http
PUT /parent/v1/students/st_01/feedbacks/fb_03/receipt
Authorization: Bearer <token>
Content-Type: application/json
Idempotency-Key: <unique-key>

{"version":2,"action":"REQUEST_CONTACT"}
```

## 5. 学情、报告与资料（第二批）

| 方法及路径 | 输入 | 成功 data |
|---|---|---|
| GET S/learning | subject_id、start、end | subjects:[{subject_id,name}]、exams:[{exam_id,title,exam_date,score?,max_score?,feedback_id?,comparable:boolean}]、skills:[{name,correct_rate?,sample_count,needs_practice}]、practice_file_id?、report_id? |
| GET S/reports | subject_id?、start?、end?、分页 | 每项 report_id、title、subject_id、subject_name、start、end、teacher_id、teacher_name、summary、published_at |
| GET S/reports/{report_id} | 无 | 摘要字段加 comment、goal、skills[]、feedback_ids[]、files:File[]、practice_file_id?。报告按发布时快照展示 |
| GET S/files | subject_id?、kind?=PAPER/REPORT/PRACTICE、month?=YYYY-MM、分页 | 每项 File 加 subject_id、subject_name、published_at、source_type、source_id |
| GET S/files/{file_id}/content | Bearer 令牌，文件 ID 取自已授权资源 | 文件流，正确 Content-Type、Content-Length、Content-Disposition，失败返回错误状态及 JSON。禁止整班 ZIP、永久公开地址及内部存储路径 |

File 最小字段为 file_id、name、kind、mime、size_bytes。首版建议 PDF、JPEG、PNG。原始文件按家长和资源逐次鉴权，检查发布状态、归属及校区。缓存文件在切换、撤权或退出后清理。只有单次考试时不显示趋势。知识点统计口径、最低样本量与可比规则请由教研确认后在服务端统一实现。

## 6. 课程、考勤、课时（第二批）

| 方法及路径 | 输入 | 成功 data |
|---|---|---|
| GET S/lessons | start、end，按实际课节日期 | items:Lesson[]，调课后日期、取消状态及跨年周由服务端处理 |
| GET S/lessons/{lesson_id} | 无 | Lesson 加 attendance?、linked_lesson_id?、package_id?、charge_status、charge_delta?、charge_note? |
| GET S/attendance | start、end、status?、分页 | summary:{present,makeup,leave,absent,late}、items:[{attendance_id,lesson_id,date,subject_name,status,linked_lesson_id?,charge_delta?}] |
| GET S/packages | 无，非分页 | items:[{package_id,course_name,subject_id,unit,purchased,bonus,total,used,remaining,expires_on?,low_balance:boolean,as_of,sync_status}]，同科多包不得隐式合并 |
| GET S/packages/{package_id}/entries | start、end、分页 | opening_balance、closing_balance、as_of、items:[{entry_id,occurred_at,type,reason,delta,balance_after,lesson_id?,reversal_of?}]。期初、期末针对整个区间 |

Lesson 包含 lesson_id（单次课节唯一标识）、class_name、subject_id、subject_name、teacher_id、teacher_name、room、starts_at、ends_at、status。建议课程状态 SCHEDULED/COMPLETED/CANCELLED，考勤状态与现有 PRESENT/LATE/LEAVE/ABSENT/SUSPENDED/MAKEUP 对齐。补课和原课互相关联。统计是否包含补课必须明确，避免重复计数。

台账必须可核对，扣减为负、返还为正，冲正关联原流水。期初加区间净变动等于期末。缺数据用 sync_status=UNAVAILABLE 与 null 区分真实零余额。缺勤扣费、赠课、有效期、低余额阈值、预扣和退款均由教务定义。原型的扣课规则与数量不作为生产依据。

## 7. 上游配套与验收

**另行评审的上游能力**　学校创建、撤销邀请和对外联系人管理。教师按考试名单逐人创建草稿，关联本人权限内的学生与文件，预览后发布、修订或撤回。阶段报告按周期发布。发布成功后生成站内消息，按家长分别展示已读和回执，沟通请求进入教师待跟进列表。微信自动通知的模板、授权及发送通道待验证，发送失败不回滚已发布内容。原始跟进记录与外发内容分开存取。

**接口联调验收**

1. 两校、两家长、两孩子交叉验证。更换 student_id、附件 ID、旧卡片或旧令牌均不能读取他人数据。未绑定只见核验与咨询。
2. 发布 → 列表未读 → 详情 → 已读 → 确认或沟通 → 教师查询。覆盖并发重复、取消确认、版本冲突、撤回和解绑后旧文件。
3. 跨年周、取消返还、缺勤、补课、多个课包、余额为零、同步失败分别验证，明细能回到正确课节。
4. 同时验证超大字符串 ID、分页、无报告、未公布成绩、网络超时、无权限和会话过期。加载失败不伪装空数据。
5. 后端评审请先确认家长身份模型、邀请核验、学生主键、台账来源、成绩发布条件及文件权限。现有师生接口权限不放宽。正式接入需独立授权与回归，撤回时关闭新增入口，保留原师生功能及审计。

## 8. 手机端交接

预览命令 `npm run dev:parent:h5`、`npm run dev:parent:mp-weixin`。独立构建 `npm run build:parent:mp-weixin`（导入 `dist/parent/mp-weixin`）和 `npm run build:parent:h5`。常规构建不注册预览路由。示例数据仅存内存，刷新重置，微信、电话、PDF 与绑定均为模拟。

| 手机端文件（src/pages/parent） | 接入依赖 |
|---|---|
| index.vue、account.vue | 身份、绑定、档案、联系人、首页摘要 |
| inbox.vue、feedback.vue | 消息与详情、已读、独立回执 |
| academic.vue | 课表、考勤、流水及关联课节 |
| report.vue、Skills.vue、Materials.vue、library.vue | 个人学情、报告、资料检索与受控下载 |
| family.js、preview.js | 预览状态与示例，禁止在正式请求失败时回退到样例。生产层需复用 src/utils/request.js 约定，并隔离家长与师生会话 |

预览用目标类型和 ID 关联消息，每个目标只有一条样例。正式接口必须按 message_id、feedback_id 和 version 精确标记，回执和课时以服务端为准。
