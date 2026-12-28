# xxw-uniapp 手机端开发规则

跨端接口、权限和流程变更时核对后端 docs/client-coverage.md 与 docs/client-e2e.md，维护本端真实浏览器用例和业务说明。完整联合回归仅在三端已授权的任务中运行，不访问业务库。

接口操作码按相邻后端 docs/business-index.md 核实，状态、条件必填和异常查 docs/business-rules.md 及对应服务。检查脚本按源码模块匹配专题，不能只更新生成文件。操作码快照与当前源码冲突时先查实际映射，不能直接改权限绕过检查。

每次开发主动核对[调用索引](docs/api-usage.md)和对应业务流程。完成源码与专题变更后运行 npm run docs:sync、npm run docs:check，并复核生成差异。只读任务不运行同步命令。有基线的推送和拉取请求会检查业务源码与专题文档是否一起变更。只改生成索引或导航不能代替专题核对。若确认没有可观察的行为变更，在最新提交正文以 Docs-reviewed: 记录原因。

适用于本仓库所有页面、组件、接口、配置、脚本、测试和文档。每次任务先读本文。可复制的任务入口见 [总提示词](./总提示词.md)。

## 自动维护文档

涉及接口时主动只读执行 `node ../XINXIWANG-develop/backend/scripts/api-show.mjs POST /attendance/startAttendance`，替换为目标方法和路径。核对参数、类型、必填项与响应。动态字段或未注明必填时继续核实服务校验，不在手机端任务中运行后端生成脚本。

每次任务主动执行，无需提醒。先查 [手机端文档导航](docs/README.md) 对应章节，可只读查阅 ../XINXIWANG-develop/backend/docs/business-map.md，并按路径搜索同目录 api-index.md。用结果缩小下文取证范围，保留逐项核实要求。

页面入口、角色范围、调用顺序、字段、状态或错误处理变化时，同次更新手机端已有专题对应小节。家长端接口见 [家长端后端API对接文档](docs/家长端后端API对接文档.md)。无对应专题时按业务建短文并补入口。记录动作、接口、结果、异常和验证依据。只读任务不改文档。交付前检查文档差异与链接，说明同步结果或无需更新的原因。保持下文跨仓库只读边界。

## 1. 写入边界与人工审核

| 项目 | 路径 | 日常权限 |
| --- | --- | --- |
| 手机端 | `E:\coding\xxw-uniapp` | 仅在此目录内按任务需要修改 |
| Web 前端 | `E:\coding\xxw-server-front-main` | 只读，用于查找已有实现、调用和测试 |
| 后端 | `E:\coding\XINXIWANG-develop\backend` | 只读，用于核实接口与业务规则 |

- 开始和结束都检查手机端 `git status --short`。保留已有改动，不覆盖、回滚或格式化无关文件。检查实际写入路径，禁止通过链接、生成器或脚本越界。
- 在 Web 和后端目录仅做只读检索。禁止改文件、安装依赖、生成构建产物、切换分支、提交或执行写库脚本。后端从当前 `backend/src/main` 查起，排除备份、日志、上传目录和编译产物。
- 需要改 Web 或后端时，停下依赖该改动的部分，继续独立可做的手机端工作。提交下方审核说明。**只有人工明确审核通过并授权具体范围后，才能在批准范围内改动对应项目。** “完成手机端功能”、目录可写、工具执行获准均不代表跨项目审批通过。

> 人工审核单  
> 需求与受阻步骤：  
> 已查文件、方法及现有行为：  
> 无法复用的原因及仅改手机端可达到的范围：  
> 拟改项目、文件、接口与最小变更：  
> 对既有调用、权限、数据、兼容性的影响及验证与回退方式：  
> 待人工决定的事项：

## 2. 先取证，再开发

按用户动作逐项核实，例如“查看列表”和“提交修改”分别查证。可在任务回复中记录，沿用已有记录即可，无需每次新建文档。

1. **查手机端**。检查 `src/pages.json`、目标页面及已有请求、组件、工具和测试，确认目标平台与角色。初次制定规则时项目为 uni-app + Vue 3 + Vite + JavaScript，仅有示例首页。后续以实际代码为准。
2. **追 Web 调用**。从 `src/views`、`src/components` 找到触发动作，跟到 `src/api/*.js`、`src/utils/request.js` 及相关工具。查清参数组装、转换、调用顺序、权限展示和异常处理。没有 Web 调用时，可以使用已从后端完整核实的能力。
3. **核后端实现**。下文 Java 路径相对 `backend/src/main/java/org/xxwschool`。合并 `controller` 类和方法的映射，查看参数注解、DTO、`config/WebSecurityConfig.java`、权限注解和认证过滤器。追到实际服务、查询、序列化及异常处理，必要时查 `backend/src/main/resources` 和相关测试。核实数据范围、状态变化、事务与副作用。
4. **记录依据**。每项至少写明“动作及角色 → HTTP 方法与路径 → 参数位置、字段和类型 → 成功与失败返回 → 后端文件及方法 → Web 对应调用与复用点”。涉及分页、空值、日期、枚举、上传、幂等或权限时补齐相应约束。纯样式修改只核对受影响页面和交互。
5. **处理缺口**。业务事实以后端当前实现为准。Web、旧文档和示例仅作线索。部署行为不一致时核对版本、环境与代理，明确列出差异。无法证实时标为未确认，暂停依赖项。禁止猜路径、补造字段、枚举、角色、默认值、统计口径或成功结果。禁止用假数据、静默降级、轮询猜测接口或前端自行放宽权限来填补缺口。

## 3. 复用顺序与维护成本

1. 优先调用已有后端能力。筛选范围、排课、计分、权限、业务状态流转等交给后端。手机端只做必要的交互校验、展示转换和平台适配，保存结果以后端响应为准。
2. 优先复用手机端现有模块。同一接口统一封装，页面不散写 URL、鉴权和错误码。首次需要时可按 `src/utils/request.js`、`src/api/<业务域>.js`、`src/components/` 分层。沿用 Web 中语义一致的函数名、参数和返回约定，减少对照成本。按需创建，避免预建空架构。
3. 检查已有共享包和 Web 纯函数。能通过已支持的依赖直接复用就直接用。只有平台差异要求时才做薄适配。必须移植的纯逻辑保留来源路径、函数名及一致性用例，后续修改对照验证。提取跨仓共享包涉及外部改动时先走审核。
4. 禁止整页复制 Web 组件或通过绝对路径、软链接依赖旁边的仓库。将 Axios、Element Plus、DOM、浏览器存储和路由依赖隔离在平台边界，手机端优先使用 uni-app 组件及 `uni.*` 能力。新页面注册到 `src/pages.json`。按目标端检查返回、键盘、安全区及加载、空、错误、无权限状态。

## 4. 请求与会话核查要点

- 基础地址集中按环境配置。Web 的 `vite.config.js` 在启用代理时会移除匹配的 `/api` 前缀。手机端须核实实际网关与目标平台，避免照搬代理或重复拼接。不得提交密钥、真实凭据或记录令牌、密码、学生隐私数据。
- 对采用 `result/Result.java` 的接口，保留 `code/message/data/permissions`，结合 HTTP 状态和 `result/ResultCode.java` 判断，业务成功码为数字 `200`。分别处理网络失败、HTTP 错误、业务失败和文件响应。不得把所有成功结果都解包成 `data`。
- 对照 `filter/JwtAuthenticationFilter.java` 与 Web 请求拦截器。受保护请求使用 `Authorization: Bearer <token>`。区分登录失败、会话失效和权限不足。处理 HTTP 与业务码两种 401，避免旧请求清掉新会话或覆盖新权限。登录失败不触发循环跳转。
- 对照 Web `src/utils/jsonContract.js` 的 `parseLossless` 和 `normalizeIds`。涉及大整数时先确认平台能拿到原始文本，在 JSON 数值解析前保护精度。测试超过安全整数范围的 ID 往返，禁止先丢精度再转字符串。
- 提交时防重复点击。对分配编号、发布、保存等有副作用的请求，未经证实幂等不得自动重试。超时后先核实服务端实际状态。

## 5. 已核实的对照示例

以下用于示范查法。开发时重读当前代码，不能把单个接口的行为推及其他接口。

| 动作 | 当前实现 | 核对位置 |
| --- | --- | --- |
| 登录 | `POST /user/login`，JSON 字符串字段 `username`、`password`，不带旧令牌。成功调用 `Result.success(String)`，令牌在 **message**，禁止把它当提示语显示 | `controller/UserController.java#login`、`pojo/LoginRequestDTO.java`、`result/Result.java`，Web `src/api/user.js`、`src/views/Login.vue` |
| 登录后确认权限 | 带令牌 `GET /user/me`，成功返回 `data.account` 和 `data.roles`，权限在顶层 `permissions`。不能假定有姓名、头像等资料 | `UserController#me`、`Result#currentPermissions`，Web `getMe` 和 `Login.vue` |
| 工作台课表 | `GET /course/workbench/timetable`，查询参数 `start`、`end` 为 LocalDate。类级权限限 ROOT、ADMINISTRATOR。结束日期不得早于起始日期，且必须早于起始日期加一年。不能据此开放教师、学生课表 | `controller/WorkbenchController.java#timetable`、`service/WorkbenchResources.java#timetable`，Web `src/api/workbench.js`、`src/components/schedule/Timetable.vue` |

## 6. 交付检查

- 在手机端目录按 `package.json` 的实际脚本验证。H5 可用 `npm run build:h5`，微信小程序可用 `npm run build:mp-weixin`。按需求选择目标端，构建通过不能代替联调或真机验证。文档改动检查路径、引用和内容即可。
- 按改动验证正常、空数据、无权限、会话过期、网络失败及重复提交等相关场景。只使用获授权的测试环境和测试数据，测试替身限测试范围，不接入正式运行路径。
- 复查 `git diff --check`、`git diff` 和 `git status --short`，另查新增文件。交付说明列出实际改动、后端依据、复用点、验证结果、未验证项及待审核事项。没有运行的验证明确标注原因。
