# 手机端文档导航

[手机端三阶段开发计划](手机端三阶段开发计划.md)列出已确认的功能取舍、任务依赖和验收条件。当前实现以业务流程与源码为准。

三端工作区可查相邻后端 docs/client-coverage.md 和 docs/client-e2e.md。联合回归使用 H2、真实浏览器和本机 HTTP，独立前端测试不替代联合验证。

先查[手机端业务流程](业务流程.md)，再按操作权限查[前端调用索引](api-usage.md)。

从 [开发规则](../AGENTS.md) 开始，按角色和用户动作查 src/pages.json、页面和 src/api。保留 Web 和后端只读边界。

| 范围 | 当前依据 |
| --- | --- |
| 登录、课表、考勤和学习 | src/api/user.js、school.js、attendance.js、study.js，及对应页面和测试 |
| 家长学习报告 | [已接入的只读查询](家长端后端API对接文档.md) 和 src/api/familyReports.js。需要前后端开关和服务端绑定 |
| 家长微信入口 | [家长服务与验收](家长端后端API对接文档.md) 对应 src/pages/family/home.vue 和 src/api/parentPortal.js。普通微信生产包默认开启，独立于[预览原型](parent-prototype.html)及[初版设计](家长端小程序开发计划.md) |

在后端仓库根目录运行 `node scripts/api-show.mjs GET /learning-reports/family` 即可只读查阅接口。该请求依据当前会话查询，不由客户端指定学生。缺少相邻后端时注明未核实的内容。

## 自动同步与检查

嵌套检出时自动定位 `../../XINXIWANG-develop/xxw-backend`，单层检出时从上一级寻找后端，也兼容目录名 `backend`。同步日志中的 contract 应指向当前 openapi.json。使用 `--offline` 时仅检查本地快照。

H5 和微信小程序开发命令启动前执行 npm run docs:check，只检查，不写回索引。需要更新时，在获准的变更范围内显式执行 npm run docs:sync 并审核差异。构建前和 CI 执行 npm run docs:check，发现差异时失败。显式同步只改生成文件，业务规则由开发者或 AI 对照源码更新。

默认读取相邻后端 docs/openapi.json 和同目录 business-index.md，核对方法、路径与操作码，可用 XXW_OPENAPI 指向指定契约文件。独立检出和 CI 用仓库内 scripts/docs-routes.txt，不能据此确认最新后端或实际部署。检查包含文档链接、显式方法与路径和源码调用，不校验全部字段、代码块与业务语义。有基线的推送和拉取请求会检查业务源码与专题文档是否一起变更。常见模块按变更文件名匹配对应专题，未识别源码仍要求专题变更。只改生成索引或导航不能代替专题核对。若确认没有可观察的行为变更，在最新提交正文以 Docs-reviewed: 记录原因。

## 微信正式发布前
学校家长服务启用的正式版本用 npm run verify:release 依次运行测试、普通微信构建、微信编译检查与正式入口检查。需要 WECHAT_DEVTOOLS。任何一项失败均停止，不上传。主包和分包都禁用预览页面。暂时关闭家长入口的版本需另行审核，不能沿用家长服务已启用的通过结论。核对后端开关、域名、绑定、真机与回退包，人工上传与审批。
