<p align="center">
  <img src="src/assets/branding/favicon.svg" alt="React Boilerplate AI Ready Logo" width="88" height="88" />
</p>

<h1 align="center">React Boilerplate AI Ready</h1>

让 AI 按统一规范开发前端，也让人更容易接手和维护。

AI 可以很快生成页面，但在缺少项目约定时，今天写的设备列表和明天写的订单列表，可能用了不同的组件库、分页逻辑和错误提示。换个项目或 AI 工具，团队又要从头解释一遍。

这个 React + JavaScript 脚手架把设计系统、公共组件、页面模板、登录鉴权和测试放在一起。[AGENTS.md](AGENTS.md) 和按任务组织的开发指南告诉 AI 去哪里找现成实现、如何扩展、写完怎么验证。团队自己写代码、审查改动或接手其他项目时，也能沿用同一套约定。

现在，这套协作方式从页面开发延伸到了后端接口设计。你描述业务流程，AI 可以在做页面时同步起草接口，用模拟数据跑通流程，再把待确认的规则交给你和后端一起核对。

## 这个脚手架能帮你做什么

- **把需求说清楚就能开始。** 例如「做一个设备管理页，能按名称搜索、新增、编辑和删除，先让我在手机上试试。」使用向导里还有更多提示词。
- **让不同页面看起来像同一个产品。** 从三套设计预设和现成布局起步，在 Design Playground 里预览、调整并保存外观。产品名称和 Logo 也能统一替换。
- **复用已有业务流程。** 列表分页、接口请求、Redux 状态、表单校验和操作反馈都有示例，开发下一个模块时可以沿用。
- **把接口设计一起做出来。** 新页面需要接口时，AI 同步写出接口契约：路径、字段、返回数据、业务规则和错误码，并配好 Mock 和契约测试。后端照着实现，联调、交接都对着同一份说明书；不需要时整个项目或按模块关掉即可。
- **没有后端也能试用。** 自带登录和用户 Mock，页面按契约对 Mock 跑通再交后端。已有后端也可以直接接入。
- **让 AI 验证改动。** 用单元和组件测试检查逻辑与交互，再用 Playwright 检查桌面和手机上的实际页面。接口测试还能对照契约检查 Mock。

### 技术选型为什么适合 AI 协作

- **shadcn/ui 的组件源码就在仓库里。** AI 可以先看真实参数和交互示例，再组合已有组件。缺少控件时，可查[官方 Registry](https://ui.shadcn.com/docs/registry)，用 CLI 按需引入。
- **Tailwind CSS 把样式放在组件结构旁。** AI 调整布局时能同时看到间距、响应式和交互状态。颜色等共用样式通过语义 Token 统一管理，换主题时无需逐页改色。
- **JavaScript、Vite 和测试脚本提供统一的开发流程。** AI 和开发者可以用同一组命令预览修改、复现问题并验证修复。
- **契约是 OpenAPI + JSON Schema 的纯文本，并带自动校验。** AI 读得懂也改得动；`npm test` 会对照契约检查 Mock 的响应、错误码，并核对每个接口是否都有 Mock，页面和接口不容易对不上。

团队还可以按 shadcn Registry 协议跨项目分发组件和模板。仓库里的[本地注册表](docs/design-playground.md)用于展示预览，当前未搭建分发服务。

## 如何阅读

| 你想做什么           | 从这里开始                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 先试用，再调整外观   | [开始开发](#开始开发) → [多主题 Design System](#多主题-design-system) → [页面模板](docs/page-templates.md)                   |
| 让 AI 做页面或改功能 | [AGENTS.md](AGENTS.md) → [项目 Skills](#项目-skills)，也可以直接描述需求                                                     |
| 和后端确定接口       | [要不要契约和 Mock](#要不要契约和-mock) → [接口设计规范](docs/api-conventions.md) → [契约维护](docs/contract-development.md) |
| 开发或审查业务数据层 | [Redux 与异步接口开发](docs/redux-development.md) → [模板入口](docs/templates/redux/README.md)                               |
| 自己开发或审查代码   | [技术栈和目录](#技术栈和目录) → [业务开发指南](docs/development.md) → [常用命令](#常用命令)                                  |
| 验证和上线           | [浏览器验证](#浏览器验证) → [单元与组件测试](#单元与组件测试) → [环境配置](#环境配置) → [发布](#发布)                        |

## 开始开发

使用 Node.js 22.12+（22.x）、24.x 或 26+ 与 npm。在仓库根目录安装依赖：

```bash
npm ci
```

| 开发方式           | 启动命令           | 默认地址                | 准备工作                                                            |
| ------------------ | ------------------ | ----------------------- | ------------------------------------------------------------------- |
| 先看页面，无需后端 | `npm run dev:mock` | `http://127.0.0.1:3001` | 使用 **admin** / **admin123** 登录                                  |
| 连接真实后端       | `npm run dev`      | `http://127.0.0.1:3000` | 在 [src/config.js](src/config.js) 中替换 `dev.proxyTarget` 示例地址 |

Mock 就是用本地模拟接口代替后端。项目自带的 Mock 提供登录、用户信息、token 刷新、退出和修改密码，沿用真实请求和鉴权流程。重启开发进程后密码恢复，模拟会话失效。未配置的 `/api` 请求返回 404，不会转发到后端。生产构建和 preview 不启用 Mock。

登录后可从使用向导查看提示词，或进入[设计系统](#多主题-design-system)预览页面模板。

## 要不要契约和 Mock

**什么是契约？** 契约就是前后端共用的接口说明书，写清楚页面发什么、后端返回什么、业务上有哪些限制。后端按它实现接口，前端用它核对 Mock 和联调结果。

- **默认开启**（`managed`）。需要新接口时，AI 随页面一起起草契约、编写 Mock 和测试。
- **已有后端**。把 [api-policy.json](api-policy.json) 的 `defaultMode` 改为 `external`，或直接对 AI 说「整个项目沿用已有接口，只写页面，不用契约和 Mock」。已有资料保留。
- **个别模块例外**。例如默认用 `external`，只给设备管理设计接口，可设 `"domains": { "设备管理": "managed" }`。业务域按 OpenAPI 操作的第一个 tag 匹配，详见[接口维护模式](docs/contract-development.md#接口维护模式)。

## 项目 Skills

Skill 是给 AI 的任务指南。默认模式下，可以分两步完成页面和接口设计。

1. 用 [create-ui-page](.agents/skills/create-ui-page/SKILL.md) 开发页面。

   > 做一个设备管理页，支持按名称搜索、分页、新增、编辑和删除。用 Mock 验证流程，列出需要我确认的业务规则。

   AI 起草分页列表或树形目录的接口时，会参考[契约默认规则](docs/contract-defaults.md)。接口路径和字段写入 [OpenAPI](contracts/openapi.yaml)，业务规则写入按需创建的 `contracts/modules/<业务域>.md`。默认规则会标明来源，方便你核对。

2. 用 [refine-contract](.agents/skills/refine-contract/SKILL.md) 在交给后端前审查契约。

   > 只读检查设备管理契约，重点看设备重名、无权编辑和删除失败时怎么处理。列出遗漏和待确认项。

   确认后再授权 AI 落实规则或冻结契约。定稿后的变更流程见[契约维护](docs/contract-development.md#状态与编辑规则)。

工具没有自动发现时，让 AI 先读 [AGENTS.md](AGENTS.md)。更多示例见[项目 Skills 使用与验证](docs/agent-skills.md)。

新增或提取公共组件时使用 [create-ui-component](.agents/skills/create-ui-component/SKILL.md)。简单文案和局部样式修改可直接处理。

### 错误码

排查接口错误时查[错误码文档](docs/error-codes.md)。维护 `managed` 域业务错误码时，更新[项目登记表](contracts/error-codes.yaml)，运行 `npm run error-codes:build` 生成文档，再用 `npm run error-codes:check` 核对。系统错误码快照只读，生成文档不要手改。

## 常用命令

开发服务见[开始开发](#开始开发)。`npm test` 包含接口策略检查及测试、错误码同步检查、Redux 规范、Vitest、设计、Mock 和契约测试。Playwright 需单独运行。

```bash
npm test                       # 运行上述检查和测试
npm run check:api-policy       # 检查接口维护策略、业务域与 Mock 路由
npm run test:contract          # 校验接口契约与 Mock 的一致性
npm run error-codes:build      # 生成 docs/error-codes.md
npm run error-codes:check      # 检查错误码文档是否同步
npm run test:mock              # 模拟接口与运行模式
npm run test:redux             # Redux 请求分层、四文件完整性、注册与契约反查
npm run test:design            # 设计系统、导航与注册表等
npm run check:registry         # 单独检查组件和页面注册表
npm run test:vitest            # 单元与组件测试
npm run test:unit              # 纯逻辑
npm run test:components        # React 组件交互
npm run test:watch             # Vitest 监听模式

npm run test:e2e:install       # 安装 Chromium
npm run test:e2e               # 桌面与手机
npm run test:e2e:headed        # 有界面的桌面测试
npm run test:e2e:ui            # Playwright UI
npm run test:e2e:visual        # 视觉比较
npm run test:e2e:visual:capture # 生成候选截图
npm run test:e2e:production    # 独立生产构建与浏览器检查
npm run test:e2e:report        # 查看开发环境测试报告

npm run eslint                 # JavaScript 检查
npm run stylelint              # CSS 检查
npm run stylelint:fix          # 自动修复可处理的 CSS 问题
npm run format:check           # 格式检查
npm run format                 # 格式化项目
npm run build                  # 生产构建
npm run build:staging          # 测试环境构建
npm run preview                # 本地预览构建产物
npm run clean                  # 清理 build/static
```

## 多主题 Design System

本地默认显示“使用向导”，也可从右上角开发工具菜单再次打开。向导地址为 `/getting-started`，包含简短 AI 提示词与项目仓库链接，仅开发环境可用。首个业务模块接入时，将左侧向导菜单和默认首页替换为业务入口，具体步骤见 [业务开发指南](docs/development.md#首个业务模块与默认使用向导)。

本地开发时通过右上角开发工具（调色板图标）菜单进入设计系统，也可打开 `/design-playground` 无需登录预览三种预设：Modern SaaS、Industrial Pro、Creative AI。支持浅色 / 深色、三种信息密度及 Standard Admin / Workspace / Monitoring 布局。调整先在预览会话中生效，点击“保存到项目”后写入项目默认配置和 Token 覆盖，供后续开发与生产构建使用。

页面顶层分为“页面模板”和“组件库”。页面模板包含通用列表页、Dashboard、工业监测、静态 AI 工作台；组件库提供基础与公共组件的真实交互示例。示例使用静态数据，不接业务数据接口或 AI 服务，全局顶栏支持恢复已有登录态。

可手动调整 Token 并即时预览，支持暂存、撤销、恢复项目配置、保存到项目、导出已保存 JSON、导入 JSON 到预览以及复制给 AI Agent。保存写入 `src/design-system/project-design.json` 与 `src/design-system/tokens/project.css`，不会自动 Git 提交；源码修改由 Vite 热更新展示。左侧菜单不放设计系统入口，生产构建不提供 Playground 路由、顶部入口或设计配置写入接口。主题、布局、组件 API 与协作规则见 [设计系统文档](docs/design-system.md)。

## 环境配置

`src/config.js` 集中管理应用配置：

- `host`、`hotLoadPort`：本地开发服务地址和端口。
- `app.title`：产品名称，统一用于 Header、登录页、HTML 模板和页面标题。
- `app.showLogo`、`app.logoSize`、`app.logoSrc`：图形 Logo 开关、尺寸和替换图片，见 [Branding 规范](docs/design-system.md#branding示例品牌与个性化)。
- `environments`：`dev / staging / prod` 的接口地址及业务参数。

| 命令                    | Vite mode   | 应用环境 |
| ----------------------- | ----------- | -------- |
| `npm run dev`           | development | dev      |
| `npm run build:staging` | staging     | staging  |
| `npm run build`         | production  | prod     |

也可以通过 `STAGE=staging npm run build` 显式指定应用环境。配置修改后重启开发服务；环境配置在构建时确定，部署后修改进程环境变量不会改变已有产物。客户端配置会进入浏览器代码，不要放密钥。

开发环境的 `apiUrl` 为 `/api`。例如请求 `/api/authorizations` 时，Vite 会去掉 `/api` 前缀，转发到 `dev.proxyTarget` 对应的后端。staging 和 prod 使用各自的 `apiUrl`；直接跨域访问时，后端需要配置 CORS。

开发代理仅用于 `npm run dev`。生产部署如果使用相对 `/api` 地址，需要由部署服务器配置反向代理。

## 技术栈和目录

项目使用 React 19、React Router 7、Redux 5、Vite、shadcn/ui 和 Tailwind CSS 4。设计预设与组件示例见 [Design Playground](docs/design-playground.md)，复用范围见[页面模板](docs/page-templates.md)。

```text
AGENTS.md                            AI 开发规范入口
.agents/skills/                      页面、公共组件与契约审查流程
api-policy.json                      默认接口维护模式与业务域覆盖
contracts/                           OpenAPI、契约元数据与错误码登记
docs/                                设计、业务开发、接口契约与测试指南
scripts/                             接口维护策略检查与错误码文档生成
vite.config.mjs                       Vite 开发与构建配置
vitest.config.js                      Vitest 配置，复用 Vite 编译与别名
playwright.config.js                  Mock E2E、桌面/手机与视觉测试
playwright.production.config.js       独立生产构建和 preview 测试
vite/source-conventions.mjs           .js JSX 与 CSS Modules 文件处理
vite/mock-api.mjs                     开发模拟接口入口
vite/mock/                           Mock 路由、鉴权处理与辅助函数
vite/design-save.mjs                  开发态设计配置源码保存接口
components.json                      shadcn/ui CLI 配置
jsconfig.json                        编辑器路径别名与 JSX 配置
src/template/index.html              HTML 模板
src/index.js                         React 入口
src/config.js                        应用与环境配置
src/components/ui/                   shadcn/ui 基础组件（含 Field / FieldError）
src/components/                      页面布局和公共业务组件
src/components/AppLogo/              可替换的 SVG / 图片品牌图形
src/components/BrandIdentity/        Header、登录页共用的图形与产品名称
src/containers/                      登录、修改密码、使用向导和业务模块
src/containers/GettingStarted/        开发态使用向导与简短 AI 提示词
src/containers/DesignPlayground/      开发态页面模板、组件库与设计配置面板
src/containers/DesignPlayground/gallery/previews/FormExample/  RHF + Zod 可运行表单示例
src/design-system/appearance/        外观状态与主题应用
src/design-system/layouts/           标准后台、工作台和监测布局
src/design-system/tokens/            全局主题、密度及项目覆盖 CSS
src/design-system/project-design.json 已保存的默认外观、布局与 Token 覆盖
src/routes.js                        路由与登录保护
src/reducers.js                      Redux reducer 注册
src/utils/                           请求、鉴权、缓存、错误与跳转工具
src/utils/cn/index.js                 cn 样式合并工具
src/assets/css/main.css              Tailwind 入口与全局 Token 导入
tests/setup.js                      RTL 匹配器与测试状态清理
tests/unit/                         Vitest 纯逻辑测试（.test.js）
tests/components/                   RTL 组件交互测试（.test.jsx）
tests/*.test.mjs                    Node 设计、导航、接口策略与 Mock 测试
tests/contract/                     契约加载、响应断言与错误码测试
tests/redux/                        Redux 规范检查与用例
tests/e2e/                          Playwright 交互、生产与视觉测试
tests/e2e/visual/baselines/          仅存放人工确认的视觉基准
artifacts/e2e/                       生成的报告、截图和 Trace，Git 忽略
build/                               Express 静态服务与 Docker 发布文件
```

`@/` 指向 `src/`，在 Vite 和 `jsconfig.json` 中配置。业务组件和普通逻辑使用 `.js`，支持 JSX；shadcn/ui 基础组件使用 CLI 生成的 `.jsx`。项目采用 JavaScript，不引入 TypeScript。

## UI 和样式

先检查项目公共组件和 Component Gallery，再查询缺失能力的官方文档、仓库或 CLI；官方 Skill / MCP 不是开发前提，也不会自动配置到用户环境。查询入口和示例见 [shadcn 查询与可选工具](docs/shadcn-discovery.md)。

优先组合已有组件。复杂表单使用 React Hook Form、Zod 和 FieldError，操作反馈使用 Sonner。参见[表单开发](docs/form-development.md)和 [AI 设计任务分类](docs/ai-design-guidelines.md)。

日常样式优先使用 Tailwind，主题变量在 `src/design-system/tokens/` 中定义，由 `src/assets/css/main.css` 导入。业务 `.css` 默认启用 CSS Modules，可通过 `import styles from './styles.css'` 使用局部类名；全局选择器使用 `:global`。Tailwind 入口 `src/assets/css/main.css` 为全局样式，不启用 CSS Modules。PostCSS 支持 nesting、simple vars、mixins 和 Autoprefixer。

接入参考：[shadcn/ui Vite 安装文档](https://ui.shadcn.com/docs/installation/vite)、[Vite 文档](https://vite.dev/guide/)。

## 路由和数据

`src/routes.js` 中设置 `needAuth: true` 的路由由 `PrivateRoute` 校验 token。新增业务模块放在 `src/containers/<ModuleName>/`，按需创建 `actions.js`、`api.js`、`reducer.js`、`selectors.js`，并在 `src/reducers.js` 注册 reducer。

接口通过 `src/utils/api` 的 `request()` 发起，返回业务数据在 `res.body`。异步 action 使用 `createActionAsync`，reducer 处理 `REQUEST` / `SUCCESS` / `FAILURE`。错误用 `src/utils/error` 统一提取。示例见 [Redux 与异步接口开发](docs/redux-development.md)。

## 模板和静态资源

HTML 模板位于 `src/template/index.html`，开发和构建共用。Vite 插件将它作为虚拟根入口加载，项目根目录无需创建 index.html。模板中的 `%APP_TITLE%` 根据应用配置替换，修改模板会触发浏览器刷新。

`<script type="module" src="/src/index.js"></script>` 声明 React 应用入口。构建时，Vite 会将其替换为带 hash 的 JS 产物链接，并生成独立 CSS 文件。

图片和字体使用 Vite 原生资源处理：小于 8 KiB 的资源可内联，较大资源输出为带 hash 的文件；ttf/eot 始终输出文件。

SVG 通过 `import logoUrl from './logo.svg'` 获取图片 URL，`?raw` 获取源字符串，CSS 中可使用 `url()`。通用界面图标使用 Lucide。

## 发布

`npm run build` 输出 `build/static`，可部署到支持 SPA 回退的静态服务器。非资源路由应回退到 `index.html`。

`build/server.js` 提供带 SPA 回退的 Express 静态服务，`build/Dockerfile` 用于容器部署。GitHub 部署流水线需根据项目的部署环境配置。

## 浏览器验证

首次运行先用 `npm run test:e2e:install` 安装 Chromium。`npm run test:e2e` 使用独立的 Mock 服务检查桌面和手机交互，生产构建另跑 `npm run test:e2e:production`。模拟测试通过后，仍需与真实后端联调。

视觉基准须人工确认，候选截图不会自动成为基准。报告、截图和 Trace 的查看方法见[浏览器验证指南](docs/browser-verification.md)。

## 单元与组件测试

用 `npm run test:unit` 检查纯逻辑，用 `npm run test:components` 检查组件的交互、失败和重试。两者使用 Vitest，组件测试配合 React Testing Library。示例和现有 Node 测试的分工见[单元与组件测试指南](docs/unit-testing.md)。
