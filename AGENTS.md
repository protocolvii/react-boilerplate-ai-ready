# Agent Project Notes

本文件是所有 AI Agent 的项目入口。先阅读相关文档，再检查目标模块与实际组件 API。保持已有业务流程与已确认的设计风格，不做无关重构。

## 接口维护策略

接入或修改业务接口、编写 Mock 或审查契约前，先读根目录 [api-policy.json](api-policy.json)。按 OpenAPI operation 的第一个 tag 确定业务域，优先使用 `domains` 中的域配置，未配置时使用 `defaultMode`。尚无 operation 时按已有接口资料确认业务域。纯视觉、组件内部状态和静态预览不触发此流程。

未经用户明确要求不得修改 `api-policy.json`。用户明确表示某个项目或模块“沿用已有接口，只写页面，不用契约或 Mock”即视为授权，无需说出配置名。先说明受影响的接口、路由和冻结范围，再仅将指定范围切到 `external`，保留已有资料和冻结状态。单次静态预览不改变维护模式。

- `managed` 按契约规范同步维护 OpenAPI、业务规格、Mock 和测试。
- `external` 以已有后端接口为依据，本仓库不主动新增、修改或删除该域的契约、业务规格、错误码登记和 Vite Mock。已有资产可以保留，迁移和清理由用户另定。接口资料不足或后端不可用时说明缺口，不自行设计协议或新增 Vite Mock。可用本地测试数据做组件测试，模拟结果不能作为真实联调结论。

## 按任务阅读

先读取本文件与目标源码，从下表选择最匹配的起点，只读相关章节；不要把所有匹配行展开为全文阅读清单。交付类型不明确时先看 [AI 设计任务分类](docs/ai-design-guidelines.md#根据用户目标选择能力)。

| 任务                           | 最小阅读路径                                                                                                                                                          |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 普通业务页面                   | [设计系统](docs/design-system.md) 的布局 / 组件规则 + [业务开发指南](docs/development.md) 的页面接入及所用功能章节                                                    |
| `managed` 域新增或修改后端接口 | [接口设计规范](docs/api-conventions.md) + [契约维护](docs/contract-development.md)                                                                                    |
| 新增或修改异步接口、Redux 模块 | [Redux 与异步接口开发](docs/redux-development.md) 的文件分工、模板及当前业务流程章节；表单和 Mock 按需追加                                                            |
| 页面状态 / URL 参数            | [Redux 与异步接口开发](docs/redux-development.md#url-就是页面状态)：哪些状态该进 URL、统一用 `useSearchParams`、异步默认值与非法值处理                                |
| 新增或提取公共组件             | 设计系统相关规则 + [组件开发](docs/ai-design/component-development.md)，需要收录时再读 [Component Registry](docs/design-playground.md#component-registry新增公共组件) |
| 新增通用页面模板               | 设计系统布局规则 + [页面模板](docs/page-templates.md) + [Page Registry](docs/design-playground.md#page-registry新增通用页面模板)；普通业务页不走此分支                |
| 图片或截图实现页面             | [Design to Code](docs/ai-design/design-to-code.md) + 设计系统；接入业务时追加开发指南相关章节                                                                         |
| 可交互 React 原型 / 仅生成图片 | 按目标选择 [原型](docs/ai-design/html-prototype.md) 或 [图片设计](docs/ai-design/image-design.md)，不强制串行执行                                                     |
| 修改全局 Design Tokens         | 设计系统 + [Playground](docs/design-playground.md) 的覆盖、预览与验证规则                                                                                             |
| 文案或局部样式修复             | 目标组件源码 + 设计系统相关规则；不自动执行页面创建、Gallery 注册或完整设计流程                                                                                       |
| 工具逻辑或组件测试             | [单元与组件测试](docs/unit-testing.md)                                                                                                                                |
| 页面交互、响应式或截图验证     | [浏览器验证](docs/browser-verification.md)                                                                                                                            |

发生对应操作时才追加阅读：仅 `managed` 域起草或审查契约前先看[契约默认规则](docs/contract-defaults.md)；仅 `managed` 域新增或修改后端接口看 [接口设计规范](docs/api-conventions.md) 和 [契约维护](docs/contract-development.md)；新增 API / Redux 看 [异步业务规范](docs/redux-development.md)；仅 `managed` 域编写 Mock 时看开发指南相关章节；复杂表单或统一校验反馈看 [表单开发](docs/form-development.md)；新增公共资产看对应 Gallery 注册规则；实施测试看对应测试文档。统一按 [任务收尾检查](docs/development.md#任务收尾检查) 核对，不适用项无需机械执行。

用户可以直接要求图片、原型、图片转代码或业务开发，不强制先画图或先做原型。文档不绑定具体 Agent；不能假定其他工具自动读取 AGENTS.md，需要时引导其读取本文件。

## 项目级 Skills

- [create-ui-component](.agents/skills/create-ui-component/SKILL.md)：新增、提取公共组件，或扩展其重要交互与变体。
- [create-ui-page](.agents/skills/create-ui-page/SKILL.md)：新增业务页面、可交互 React 原型、图片转页面或通用页面模板。需要后端接口时同步执行[页面契约规则](docs/agent-skills.md#页面契约规则)。
- [refine-contract](.agents/skills/refine-contract/SKILL.md)：只读审查业务规格与契约，按授权落实规则、冻结契约或处理冻结后变更。

只加载与任务匹配的 Skill；简单文案和局部样式修复不执行创建流程。不支持自动发现的 Agent 可直接读取上述文件，仍按本文和 docs 执行；不要求安装个人级工具。

发现检查、调用示例及其他 Agent 的可选兼容方式见 [项目 Skills 使用与验证](docs/agent-skills.md)。

## 技术和文件约定

- React 19、React Router 7、Redux 5、React Redux、Thunk、Reselect、Immer、redux-act-reducer；Vite、Tailwind CSS 4。
- 项目使用 JavaScript，不引入 TypeScript / TSX 或类型检查流程。业务文件即使有 JSX 也使用 `.js`；shadcn/ui CLI 源码使用官方 `.jsx`，不批量改名、格式化或无关重写。
- 优先 shadcn/ui，Lucide 图标，Sonner 通知；不引入 Ant Design 或另一套 UI 库。新增依赖需有明确用途。
- `src/containers/<ModuleName>/` 放业务页面，页面 default export；通过 `src/containers/index.js` 导出。
- `src/components/` 放公共业务组件，从 `src/components/index.js` 导出；`src/components/ui/` 从具体组件文件导入。
- 工具也使用目录，例如 `src/utils/cn/index.js`；`@/` 指向 src，模块内部用相对导入。
- 业务 `.css` 默认是 CSS Modules，不使用 `.module.css` 后缀。main.css 和 design-system/tokens 是全局 CSS，其他全局选择器用 `:global`。
- 新样式优先 Tailwind 和语义 Token。新增 UI 基础组件可运行 `npx shadcn@latest add <component>`。

## 设计与 Gallery

- 品牌配置集中在 src/config.js 的 app（title、showLogo、logoSize、logoSrc），图形与名称由 AppLogo / BrandIdentity 复用。默认 Logo 是可替换演示资产，按用户要求替换、隐藏或使用指定品牌文件，不强制沿用脚手架品牌、不重复改各页面；品牌资产无需普通组件 Gallery。详见 [Branding 规范](docs/design-system.md#branding示例品牌与个性化)。
- 当前 Design Profile 以源码和用户确认结果为准；默认 Modern SaaS / Light / Default / Standard Admin。不要擅自改动项目整体风格。
- Preset、颜色模式、密度、布局互相独立；复用现有 AppearanceProvider / LayoutProvider，不创建第二套主题或配置系统。
- 用 bg-background、text-foreground、bg-card、border-border 等语义 Token；状态色不跟随品牌色改变含义。
- 优先组合 PageHeader、MetricCard、StatusIndicator、SearchToolbar、FilterBar、DataTable、ConfirmDialog、EmptyState、SectionHeader 等公共组件。
- 新页面或组件先检查项目组件与 Component Gallery，再查询缺失能力的 shadcn 官方 Registry、文档及组合示例，决定直接复用、必要封装或说明原因后自行实现；不要强行复用不适合的组件。详见 [组件发现与选型](docs/ai-design/component-development.md#组件发现与选型)。
- 官方 Skill / MCP 仅是可选增强，不自动安装或改用户环境；没有时使用官方文档、仓库或 CLI，网络不可用则说明未核实项。入口和降级方式见 [shadcn 查询与可选工具](docs/shadcn-discovery.md)。
- 页面优先使用 StandardAdminLayout / WorkspaceLayout / MonitoringLayout，允许动态布局时使用 PageLayout。它们已含顶部与侧栏，不重复挂载。
- 新增可复用公共组件：编写 Preview，并加入 Component Registry；新增通用页面模板：编写独立预览，并加入 Page Registry。一次性页面内部组件不强制注册。
- 注册文件位于 `src/containers/DesignPlayground/gallery/`。不要把开发注册表导入正式组件或业务入口，避免生产打包设计工具。
- 设计系统与使用向导仅开发环境可用，从右上角开发工具下拉菜单进入；左侧不放设计菜单。生产不提供这些开发路由、入口或外观选择界面，向导按开发条件 lazy 加载。子菜单机制仍支持 children。
- 项目默认外观和布局以 `src/design-system/project-design.json` 为准，不自动使用外观缓存或 System 模式。Playground 调整先临时预览；导出取已保存配置、复制取当前预览、导入先恢复预览、保存才同步项目 JSON 与生成 CSS，且不自动 Git 提交。覆盖顺序和操作边界见 [项目设计配置源码](docs/design-system.md#项目设计配置源码)；不集成 AI API、对话、图片服务或 Draft 数据库。

## 业务关键约束

- `src/routes.js` 使用 `{ path, component, needAuth }`；业务后台默认 needAuth:true。路由组件从 containers 统一导出，不用其他路由配置 API。
- 首个正式业务模块接入时，移除左侧默认“使用向导”菜单，用业务菜单替换，并将 `/` 的默认向导 / 空状态改为实际业务首页或使用 React Router 跳转到首个业务路由。保留 `/getting-started` 的开发专用路由及右上角向导入口，不删除向导源码，不影响后续查阅；未要求业务首页时先与用户确认入口。
- 菜单配置在 `src/components/MainMenu/items.js`，分组使用 `{ key, label, icon, children }`，叶节点使用 to；根据 URL 选中，不传 Ant Design 菜单参数。
- 新增或修改涉及真实或 Mock 后端业务数据的列表、详情、增删改，即使只有一个页面使用，也必须在所属 Redux 领域维护 `api.js`、`actions.js`、`reducer.js`、`selectors.js` 四文件，在 `src/reducers.js` 注册 reducer，注册键与 selector 一致。已有领域直接扩展，不为每个页面或接口新建模块。
- 业务请求统一由 `api.js` 调用项目 `request`。页面通过 dispatch 发起请求，通过 selector 读取服务端业务状态，纯视图可接收 props。禁止页面或其辅助文件直接请求业务接口、调用领域 API 或用组件局部状态替代领域服务端数据。
- 纯静态页和 Gallery 本地演示无需 Redux。表单草稿、弹窗、选中行等 UI 状态可留在组件内。上传、下载、临时签名等短期结果可用已有领域的普通 thunk 返回，无需单独入库。
- `managed` 域同步维护 OpenAPI、业务规格、Mock 和相关测试。`external` 域沿用已有后端接口，Redux 数据层要求不变。 具体流程见 [Redux 与异步接口开发](docs/redux-development.md)。
- action type 加模块大写前缀；createAction / createActionAsync、createReducer 的 REQUEST / SUCCESS / FAILURE 与 Immer 用法见业务开发指南，不套用其他 Redux 库示例。
- 按[接口维护策略](#接口维护策略)处理接口变更。仅 `managed` 域同步契约与 Mock。该模式下业务成功响应无壳，更新、删除返回 204，详见[契约维护](docs/contract-development.md)。
- API 通过 `@/utils/api` 的 request 调用，默认鉴权，公开接口才设 needAuth:false。成功数据在 res.body / action.res.body，失败在 action.err；错误用 `@/utils/error` 提取。
- createActionAsync 的 dispatch 成功值在 action.success.res.body，失败原因在 rejected.failure.err；普通 thunk 以自身返回值为准。默认 action 不携带调用参数或 requestId，必须处理 reject。不重复弹通知，不在 render 中 toast；Root 已有全局 Toaster。
- 复杂业务表单推荐 React Hook Form + Zod，字段反馈复用官方 FieldError，在输入框下预留一行紧凑错误区域，避免校验时表单跳动；分页跳转等紧凑工具栏使用 ValidationPopover 浮层；操作反馈用根节点统一 Sonner，辅助说明用 Tooltip；详见 [表单开发](docs/form-development.md)。简单搜索、分页和独立开关不强制 RHF；采用自定义错误 UI 时仅该 form 使用 noValidate，不全局禁用原生校验。列表处理加载 / 失败 / 空数据、搜索与分页条件。
- 组件内通过 React Router 导航，组件外用 `@/utils/navigation`；不要整页刷新替代站内跳转。
- 登录、token 刷新、localforage 缓存、退出清理已有封装，常规业务不修改；权限仍需后端校验。
- 环境配置在 src/config.js；保留 dev / staging / prod。HTML 模板只放 src/template/index.html，不在根目录另建模板。客户端配置不能存密钥。
- 现有 moment、localforage 按现有封装使用，不因单次业务任务更换工具链、鉴权或基础依赖。

## 命令与交付验证

```bash
npm ci
npm run dev                 # 默认 3000，使用后端代理
npm run dev:mock             # 默认 3001，账号 admin / admin123
npm run eslint
npm run stylelint
npm run format:check
npm run check:registry       # 注册字段、ID、Preview 和布局检查
npm run test:design
npm run test:redux          # 业务数据层、注册与契约反查
npm run test:mock
npm run check:api-policy    # 接口变更检查
npm run error-codes:build   # 仅 managed 域登记变化时生成错误码文档
npm run error-codes:check   # 检查生成物是否同步
npm run test:contract       # 已纳入 npm test
npm run build               # build/static，生产需 SPA 回退
npm run build:staging
npm run preview
```

按 [任务收尾检查](docs/development.md#任务收尾检查) 根据修改范围选择验证：JS/React 检查 ESLint 和格式，CSS 检查 Stylelint；公共组件与页面检查适用的测试及 Gallery，路由、依赖和全局配置检查构建。全局 Token 变更额外验证 Playground；局部样式不强制执行完整主题矩阵。真实接口与模拟接口的验证范围分开说明。

新增或修改后端业务数据接入、Redux 模块或检查器时运行 `npm run test:redux`。接口变更运行 `npm run check:api-policy`，`managed` 域另跑 `npm run test:contract`。仅文档改动检查对应文档格式与链接。避免格式化无关文件；shadcn/ui 目录已排除。交付说明实际修改、验证和未覆盖内容；用户未授权时不提交、推送或部署。

## Browser Verification

浏览器配置与操作见 [浏览器验证](docs/browser-verification.md)。项目使用 JavaScript 的 Playwright Test，不添加 TypeScript。

- 新页面完成后实际在浏览器验证路由直达、布局、交互和 console 错误；关键交互在 `tests/e2e/` 添加 Playwright 测试。
- 主题、公共组件和响应式变更检查 Design Playground，至少覆盖桌面/手机、浅深色与相关预设密度。
- 无后端时可复用现有 Mock，`external` 域不得自动补建；E2E 自动启动独立 3101 测试服务，不复用未知本地实例，不把模拟结果当真实后端验证。
- 运行 `npm run test:e2e`，涉及生产路由和开发能力隔离时另运行 `npm run test:e2e:production`。生产验证独立构建，不能用 dev 通过代替。
- 失败后读取截图、browser-log 和 Trace，调查原因；不得随意删除断言、skip、放宽视觉阈值或更新基准使测试通过。
- 视觉候选可通过 `test:e2e:visual:capture` 生成，基准图片必须人工确认；Agent 未获明确授权不得更新或补建基准。
- 测试产物位于 `artifacts/e2e/`，不提交日志、临时截图或 Trace。无法执行浏览器测试时，交付中说明原因和验证边界。

## 单元与组件测试

配置和示例见 [单元与组件测试](docs/unit-testing.md)。使用 JavaScript Vitest + React Testing Library；现有 Node 测试继续保留，Playwright 独立运行。

- 修改已有逻辑时按影响范围补充并运行测试；新增纯逻辑放 `tests/unit/*.test.js`，不要复制现有 Appearance/Mock 的 Node 测试。
- 新增可复用公共组件优先测试关键交互、pending、失败与重试，放 `tests/components/*.test.jsx`；业务源码仍按项目约定使用 `.js`。
- 不要求每个简单 UI 组件都有单元测试；测试优先验证用户可观察行为和公开输入输出，不依赖内部实现。
- 运行 `test:unit` / `test:components` 或 `test:vitest`；`npm test` 汇总 Vitest 与现有 Node 测试。新增业务页面仍优先通过 Playwright 进行页面验证。
- 测试失败先调查并修复，不能通过删除、skip 或随意削弱断言掩盖问题。API 未完成时可复用既有 Vite Mock 或使用本地测试数据，不另建 MSW 系统。
