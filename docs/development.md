# 业务开发指南

本文件保存路由、Redux、接口、表单与联调的详细实现示例。项目关键约束和命令见 [AGENTS.md](../AGENTS.md)，UI 规范见 [设计系统](design-system.md)。按任务阅读相关章节，以实际源码为准。

## 新增页面的接入步骤

1. 在 `src/containers/<ModuleName>/index.js` 编写页面。
2. 在 `src/containers/index.js` 导入并导出页面，例如 `import Article from './Article'`。
3. 在 `src/routes.js` 最外层 `/*` 配置的 `routes` 数组中添加路由，放在兜底 `*` 之前：

   ```js
   { path: '/articles', component: Article, needAuth: true }
   ```

   这里使用项目的 `component` 字段，值是组件函数，不是 JSX。业务后台默认设置 `needAuth: true`；登录等明确公开的页面不加。`PrivateRoute` 负责登录校验。

4. 需要菜单入口时，在 `src/components/MainMenu/items.js` 的 `menuItems` 数组中添加 `{ to: '/articles', label: '文章管理', icon: FileText }`，并从 `lucide-react` 导入图标。
5. 涉及后端业务数据的列表、详情、增删改必须接入领域 Redux，在 `src/reducers.js` 的 `combineReducers` 中注册 reducer，字段名必须与 selector 一致。

### 首个业务模块与默认使用向导

脚手架开发环境的 `/` 默认显示 `GettingStarted` 使用向导，`/getting-started` 是稳定的开发专用地址；生产首页暂由 `Start` 显示空状态。两个向导入口与页面分包均不进入生产构建。

首次接入正式业务模块时，AI Agent 应同时：

1. 在 `src/components/MainMenu/items.js` 用正式业务菜单替换默认“使用向导”，保留递归子菜单能力；业务菜单不能继续包在开发环境条件中。
2. 将 `src/routes.js` 的 `/` 替换为业务首页，或用 React Router 跳转到已接入的首个业务路由，保留登录保护；有多个首页候选时先确认。
3. 保留开发环境 `/getting-started`、`GettingStarted` 的条件 lazy 加载及右上角“开发工具 → 使用向导”，不要把向导当成业务功能删除或暴露给正式用户。
4. 更新登录成功落点相关测试，验证业务首页、菜单、刷新及开发 / 生产差异。

后续新增业务页面不必重复调整首页。向导本身无需 Redux，也不注册到 Page Gallery。

MainMenu 根据 URL 自动显示选中状态并展开祖先菜单，不接收 `defaultSelectedKeys`、`defaultOpenKeys` 等参数。叶节点默认精确匹配，设置 `end: false` 可匹配详情等子路由。分组使用 `{ key, label, icon, children: [...] }`，支持递归子菜单；分组点击展开，叶节点 `to` 负责跳转。侧栏收起时使用 DropdownMenu 展示子导航，移动端在 Sheet 内展开。Playground 内部页签使用 `?view=`，与浏览器前进后退同步；不作为左侧业务子菜单。

参考页面：`src/containers/GettingStarted/index.js` 的布局和 `src/containers/Auth/ChangePassword/index.js` 的完整表单交互。异步业务按 [Redux 模块模板](redux-development.md) 实现；可运行的组件、表单和页面组合示例见 Design Playground。

## 页面布局与组件 API

新页面优先使用设计系统 Layout，接入见 [设计系统布局](design-system.md#布局)。以下说明既有手动组合页面的等价结构，维护这些页面时不要再重复套一层 Layout。顶部栏和侧栏各放置一次，MainPage 已处理顶部高度与侧栏宽度，不在页面重复计算偏移。

```jsx
<div className="flex min-h-screen flex-col bg-muted/40">
  <Helmet title={`文章管理 - ${config.app.title}`} />
  <MainHeader />
  <MainMenu />
  <MainPage>
    <PageHeader breadcrumb={[{ name: '首页', link: '/' }, { name: '文章管理' }]} title="文章管理" info="管理文章内容" />
    <PageContent>
      <PageSearch>{/* 搜索表单，可选 */}</PageSearch>
      <PageSection>{/* 列表或表单 */}</PageSection>
    </PageContent>
  </MainPage>
</div>
```

Helmet 从 `react-helmet-async` 导入，config 从 `@/config` 导入。面包屑格式是 `{ name, link }`，当前页面可以省略 link。

- `PageHeader`：breadcrumb、title、info、actions、children、paddingBottom。
- `PageSection`：children、paddingTop、minHeight、marginTop、fill。
- 内容区需延伸到视口底部时，配合使用 `<MainPage fill>`、`<PageContent fill>`、`<PageSection fill>`。Flex 分配标题下方的剩余高度，底部保留现有页面间距；内容超出时自然撑高并滚动。默认不开启，不写死标题高度或限制表单高度。
- `FormBox`：表单内容宽度与布局容器。
- `PageSearch`、`ListToolbar`：搜索区和列表工具栏容器。
- 业务分页从 `@/components` 导入 `Pagination`，参数是 **page、perPage、total、onChange**。不要使用其他组件库的 current、pageSize、showTotal 等参数。

后台页面保持清楚、稳定，重点是表单、列表与操作反馈。使用语义化 HTML；图标按钮有 aria-label，输入有 label，表格有表头，行使用稳定业务 ID 作为 key。

## Redux 模块：一套连贯的实现示例

完整四文件模板、命名、状态分工及列表 / 详情 / 编辑 / 删除 / 上传流程统一维护在 [Redux 命名映射](redux-development.md#文件分工与命名映射)与[四文件模板](redux-development.md#四文件模板)。从[模板入口](templates/redux/README.md)选择版本，参考[页面接入](templates/redux/integration/index.js)和[注册片段](templates/redux/integration/reducers.example.js)。

- 新增或修改涉及真实或 Mock 后端业务数据的列表、详情、增删改，即使只有一个页面使用，也必须在所属 Redux 领域维护 `api.js`、`actions.js`、`reducer.js`、`selectors.js` 四文件，在 `src/reducers.js` 注册 reducer，注册键与 selector 一致。已有领域直接扩展，不为每个页面或接口新建模块。
- 业务请求统一由 `api.js` 调用项目 `request`。页面通过 dispatch 发起请求，通过 selector 读取服务端业务状态，纯视图可接收 props。禁止页面或其辅助文件直接请求业务接口、调用领域 API 或用组件局部状态替代领域服务端数据。
- 纯静态页和 Gallery 本地演示无需 Redux。表单草稿、弹窗、选中行等 UI 状态可留在组件内。上传、下载、临时签名等短期结果可用已有领域的普通 thunk 返回，无需单独入库。
- `managed` 域同步维护 OpenAPI、业务规格、Mock 和相关测试。`external` 域沿用已有后端接口，Redux 数据层要求不变。

下文 Article 片段使用该模板的 getArticleList、createArticle、clearError、resetSubmit，以及对应 selectors；它们是教学契约，不是脚手架已有接口。新增模块必须在 src/reducers.js 注册，才能使用 state.article；保留现有 RESET_STATE 清理。

## 请求、鉴权与异步错误

领域 `api.js` 统一使用 `@/utils/api` 的 request，不直接使用 fetch 或自行读写 token。

| 参数     | 说明                                                                |
| -------- | ------------------------------------------------------------------- |
| endpoint | 与 config.apiUrl 拼接的路径，以 / 开头；不要手动加开发代理前缀 /api |
| url      | 完整地址，与 endpoint 二选一                                        |
| method   | GET / POST / PUT / PATCH / DELETE                                   |
| qs       | URL 查询参数对象                                                    |
| body     | 请求体对象                                                          |
| headers  | 额外请求头                                                          |
| needAuth | 默认 true，公开接口才设为 false                                     |

先读 [api-policy.json](../api-policy.json)，按[接口维护模式](contract-development.md#接口维护模式)确认业务域。未经用户明确要求不得修改 `api-policy.json`。`external` 域以已有后端接口为依据，本仓库不主动新增、修改或删除该域的契约、业务规格、错误码登记和 Vite Mock。已有资产可以保留，迁移和清理由用户另定。接口资料不足或后端不可用时说明缺口，不自行设计协议或新增 Vite Mock。可用本地测试数据做组件测试，模拟结果不能作为真实联调结论。

request 注入鉴权凭据并返回完整响应。`managed` 域业务成功按契约声明的 HTTP 状态码判断，响应体直接是数据（`res.body`），更新、删除返回 204，无响应体。登录、刷新直接返回会话。注销和修改密码成功后清理本地会话并跳转登录页。`managed` 域契约与 Mock 形状以 `contracts/openapi.yaml` 为准，详见[契约维护](contract-development.md)。

`dispatch(createActionAsync生成的action(...))` 返回 Promise，成功值为包含 request / success 的 action 对象，**不是直接返回 res 或 res.body**；失败会 reject action 对象。页面通过 selector 读取结果，reducer 从 action.err 提取错误。

异步请求必须处理 reject，避免 unhandled rejection。如果 reducer 已写入错误，组件 catch 不重复弹通知：

```js
dispatch(getArticleList({ page: 1, per_page: 10 })).catch(() => {
  // reducer 处理失败状态，错误由页面 effect 展示。
});
```

页面进入时清理过期错误，错误反馈在 effect 中执行，禁止在 render 中调用 toast。Root 已挂载 Toaster，不要在每个页面重复挂载。

```js
useEffect(() => {
  dispatch(clearError());
}, [dispatch]);
useEffect(() => {
  if (!err) return;
  toast.error(err);
  dispatch(clearError());
}, [dispatch, err]);
```

普通非 Redux Promise 的错误用 `getErrorMessage(err, '操作失败')` 提取；`getErrorCode` 用于确实需要按错误码分支的场景。不要同时在 catch 和错误 effect 中展示相同错误。列表的 listFailed 状态独立于一次性通知 error，清除通知不能同时清除页面的失败状态。

登录、刷新 token、退出清理已由 Auth 和 utils/auth 实现，常规业务不修改；路由保护与菜单显示不能替代服务端授权。新 reducer 需加入已有状态树，确保退出时也被 RESET_STATE 清理。

## 列表、搜索与分页

- 查询条件保存在页面本地或模块状态中，输入草稿与已提交的搜索条件区分。
- 初次加载和新搜索从第 1 页开始；切换每页数量也回到第 1 页。
- 翻页携带已提交的查询条件与 per_page，不能丢失过滤条件。
- 列表展示加载、空数据和失败状态；失败时不要将旧数据伪装成新查询结果。
- 简单列表可以使用语义化 HTML table；需要 shadcn Table 时先通过 CLI 添加，不假设它已经存在。不直接引入另一套表格或请求框架。

以下片段放在标准页面布局内，getArticleList、selectors 与 [Redux 指南的 Article 模板](redux-development.md#四文件模板) 一致：

```jsx
const [name, setName] = useState('');
const [query, setQuery] = useState('');
const { items, page, per_page, record_count } = useSelector(selectArticleList);
const isFetching = useSelector(selectIsFetching);
const listFailed = useSelector(selectListFailed);
const err = useSelector(selectError);
const dispatch = useDispatch();

useEffect(() => {
  dispatch(clearError());
  dispatch(getArticleList({ page: 1, per_page: 10 })).catch(() => {});
}, [dispatch]);
// 同时按上一节添加错误通知 effect。

const search = event => {
  event.preventDefault();
  const value = name.trim();
  setQuery(value);
  dispatch(getArticleList({ page: 1, per_page, name: value })).catch(() => {});
};
const changePage = (nextPage, nextSize) => {
  dispatch(getArticleList({ page: nextSize === per_page ? nextPage : 1, per_page: nextSize, name: query })).catch(() => {});
};
```

```jsx
<PageSearch>
  <form onSubmit={search} className="flex flex-wrap items-end gap-3">
    <div className="space-y-2">
      <Label htmlFor="article-search">文章名称</Label>
      <Input id="article-search" value={name} onChange={event => setName(event.target.value)} />
    </div>
    <Button type="submit" disabled={isFetching}>搜索</Button>
  </form>
</PageSearch>
<PageSection>
  {isFetching ? <p role="status">加载中…</p> : listFailed ? <p role="alert">加载失败，请重试</p> : (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr><th scope="col" className="p-3">名称</th></tr></thead>
        <tbody>{items.length ? items.map(item => <tr key={item.id}><td className="p-3">{item.name}</td></tr>) : <tr><td className="p-3">暂无数据</td></tr>}</tbody>
      </table>
    </div>
  )}
  <Pagination page={page} perPage={per_page} total={record_count} onChange={changePage} />
</PageSection>
```

上述示例是流程片段，不是完整页面文件。需要从 React、React Redux、模块 actions / selectors 导入所用函数，并组合标准布局及错误处理。同页可能并发发起不同查询时，增加请求标识或序列控制，避免慢响应覆盖新结果。

## 表单、新增与编辑

复杂业务表单推荐 React Hook Form + Zod，统一 FieldError、Sonner 和 Tooltip 的使用见 [表单开发](form-development.md)。简单原生表单可按下面方式实现，不批量迁移旧页面。

表单使用原生 form 和 shadcn Input、Label、Button；不使用 Form.Item、Input.Password、loading、htmlType 等其他组件库 API。密码输入使用 `<Input type="password" />`，提交按钮使用 `type="submit"` 与 disabled。

- 每个字段设置唯一 id、label 和 name；简单原生表单可用 required、minLength、maxLength、type 校验基本输入。采用 schema 和统一字段错误时使用 noValidate，避免重复原生气泡。
- 使用 FormData 获取值，字符串按业务规则 trim，数字/布尔/文件显式转换；不要把缺失值、空字符串与 0 混为一谈。
- 跨字段和业务校验失败时显示具体原因，设置 aria-invalid、aria-describedby，必要时用 role="alert"。
- 提交时禁用提交按钮，处理 reject。保存失败保留输入；成功后按需求导航或重置表单。
- 编辑表单先加载详情，再填充字段。异步 defaultValue 不会自动刷新已有输入，使用受控状态，或在详情就绪后挂载表单。

使用 [Redux 指南的 Article 模板](redux-development.md#四文件模板) 保存；此处采用 await 成功后统一反馈，不再监听 editSuccess：

```jsx
const dispatch = useDispatch();
const navigate = useNavigate();
const submitting = useSelector(selectSubmitting);

useEffect(() => {
  dispatch(clearError());
  dispatch(resetSubmit());
}, [dispatch]);

const submit = async event => {
  event.preventDefault();
  if (submitting) return;
  const data = new FormData(event.currentTarget);
  const name = String(data.get('name') || '').trim();
  if (!name) {
    toast.error('请输入名称');
    return;
  }
  try {
    await dispatch(createArticle({ name }));
    toast.success('保存成功');
    dispatch(resetSubmit());
    navigate('/articles');
  } catch {
    /* reducer 与错误 effect 负责反馈 */
  }
};
```

```jsx
<FormBox>
  <form onSubmit={submit} className="space-y-5">
    <div className="space-y-2">
      <Label htmlFor="article-name">名称</Label>
      <Input id="article-name" name="name" required maxLength={100} />
    </div>
    <Button type="submit" disabled={submitting}>
      {submitting ? '保存中…' : '保存'}
    </Button>
  </form>
</FormBox>
```

表单还需按错误处理章节读取 selectError 并添加 effect。此片段在进入页面和成功消费后调用 resetSubmit，成功反馈只在 await 后执行；已有模块若使用成功标记 effect，需按 Redux 指南记录本组件的提交归属并消费重置，避免旧标记在重入时触发跳转。不要同时使用两套成功处理。

## shadcn/ui、样式与资源

需要新基础组件时运行 `npx shadcn@latest add <component>`。`components.json` 中 `tsx: false` 生成官方 JavaScript `.jsx`，不改为 `.js` 或 `.tsx`。生成组件从具体文件导入，不要求加入业务 components/index.js。普通业务需求通过组合或业务包装组件实现，不无故修改生成目录。

业务 className 合并使用 `@/utils/cn` 的 cn。生成组件如使用其自身依赖，按生成结果处理，不为统一导入而批量改动。

```js
import styles from './styles.css';
// JSX: <div className={cn(styles.content, 'flex gap-4')} />
```

业务 `.css` 默认是 CSS Modules，不使用 `.module.css` 后缀。全局选择器用 `:global`，不要为了类名风格改动已有 CSS Modules class。`src/assets/css/main.css` 是全局入口，`src/design-system/tokens/` 也是全局 CSS；主题和 Tailwind 工具类不能被局部化。主题变量在 tokens 中定义，由 main.css 导入。

PostCSS 当前支持 nesting、simple vars、mixins；新增页面优先使用 Tailwind 与原生 CSS 变量，不额外创建一套主题值。Tailwind 动态样式使用完整类名映射，不拼接 `bg-${color}-500` 等无法静态扫描的类名。先使用主题语义类 bg-background、text-foreground、text-muted-foreground、border-border 等。

SVG、图片、字体通过 Vite 原生导入或 CSS url() 使用；SVG 默认导入为图片 URL，不是 React 组件。通用图标从 lucide-react 导入。不要为普通 SVG 资源重新添加自定义转换插件。

## 环境、模板与跳转

配置集中在 `src/config.js`，各环境在 environments 中定义，业务通过 config 读取。Vite 根据 mode 选择 dev / staging / prod，并替换 process.env.STAGE；不要在业务代码重新判断 hostname 维护第二套环境配置。示例后端域名需按实际项目配置。

开发请求由 config.apiUrl 的 /api 前缀进入 dev.proxyTarget 代理，Vite 去掉前缀。生产使用对应 apiUrl，若使用相对 /api，需要部署服务器反向代理。配置会公开给浏览器，不能存密钥。

模板只放在 `src/template/index.html`，开发和生产共用，根目录不另建 index.html。保留 module script 指向 /src/index.js，Vite 构建时转换为产物链接。主配置位于根目录 vite.config.mjs，辅助插件在 vite/。业务页面通常无需改这些文件。

组件内使用 React Router 的 useNavigate 或 Link / NavLink；组件外使用 `@/utils/navigation` 的 navigateTo / navigateReplace。站内常规导航不直接修改 location 触发整页刷新。

## 无后端联调

使用 `npm run dev:mock` 启动本地模拟 API，默认端口为开发端口加 1，账号 admin / admin123。模拟登录、用户信息、token 刷新、修改密码和退出；修改密码和会话只存在于进程内存；Vite 内部重载时保留，停止并重新启动进程后重置。切换真实接口时配置 `src/config.js` 的 `dev.proxyTarget` 并运行 `npm run dev`，代理会去掉 `/api` 前缀。

仅 `managed` 域新增或修改 Vite Mock。`external` 域缺少后端时使用本地测试数据并说明验证缺口。

现有 Mock 的 `ok()` 会附加历史成功字段，新业务直接按契约返回状态码和数据。`managed` 域新页面需要模拟数据时，在 `vite/mock/` 下新增该业务域的路由与 handler，登记到 `vite/mock/routes.mjs`，按相同请求和响应协议实现；未知 /api 接口返回 404，不伪装所有请求成功。模拟接口不得替代真实接口验证。普通 dev 使用配置的后端代理；mock 不能用于 build 或 preview。

## 任务收尾检查

按本次改动选择适用项，不要求每次执行全部流程，也不为满足清单制造接口、公共组件或模板。没有涉及的项可略过；涉及但尚未完成的项应在交付中说明。

| 检查方面 | 何时检查与收尾要求                                                                                                                                                          |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 组件选型 | 新页面或组件先完成 [组件发现与选型](ai-design/component-development.md#组件发现与选型)，说明复用的项目 / 官方能力；自行实现成熟基础能力时说明现有方案为何不足               |
| 工程接入 | 公共业务组件检查 index.js 导出；页面检查统一导出、路由及条件性的菜单、needAuth；业务数据核对注册与 selector；新增接口时核对 request 协议，仅 `managed` 域同步 Mock 路由     |
| 设计资产 | 本次新增的公共组件逐个核对 Component Gallery Preview / 注册映射；通用模板核对 Page Gallery 和页面模板说明。页面内部组件、普通业务页不机械注册；未注册的新增公共资产说明理由 |
| 真实预览 | Preview 复用实际组件，状态与交互可运行；不重复 Shell，不把业务副作用带入 Gallery。使用语义 Token，公共 API 或模板用途变化时同步相关文档和调用处                             |

`npm run check:registry` 只检查已经注册的条目，不能证明新增公共资产没有漏注册，也不能证明 lazy Preview 真正可渲染。必须核对本次变更并打开相关示例。官方基础组件可补充现有预览组，不要求每个 CLI 文件单独创建展示页。

验证按影响范围选择，命令与环境要求以 [单元与组件测试](unit-testing.md) 和 [浏览器验证](browser-verification.md) 为准：

| 改动                          | 应执行的适用验证                                                                                                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 仅文档                        | 对应文档格式、本地链接和引用的章节 / 命令；不需要构建或浏览器测试                                                                                                                                                  |
| 接口 / 契约                   | 涉及接口或契约变更时运行 `npm run check:api-policy`，`managed` 域另运行 `npm run test:contract`（均已纳入 `npm test`）                                                                                             |
| Redux 数据层                  | 新增或修改后端业务数据接入、Redux 模块或检查器时运行 `npm run test:redux`（已纳入 `npm test`），核对四文件、注册、页面调用和契约匹配                                                                               |
| JS / React / CSS              | JS 与 React 执行 ESLint、格式检查；CSS 执行 Stylelint；修复局部样式只检查相关控件、状态和受影响视口，不强制完整主题矩阵                                                                                            |
| 工具逻辑 / 交互组件           | 按影响补充和运行相关 Vitest / RTL 或已有 Node 测试；公共组件关键交互、错误和 pending 应有有意义的验证，简单静态 UI 不强制新增单元测试                                                                              |
| 页面 / 通用模板               | 用 Playwright 检查实际 URL、直达与刷新、适用的登录返回、关键交互、空 / 错误状态和桌面 / 手机；模板另检查预览深链与切换；无后端时说明静态或 Mock 数据范围                                                           |
| Gallery / 全局 Tokens         | 注册变更运行 check:registry 并实际打开新增预览；全局 Token 变更运行 test:design、Stylelint 并按 [设计系统验证](design-system.md#验证与扩展检查) 检查 Playground 主题、密度、响应式和状态保持；截图基准仍须人工确认 |
| 路由 / 依赖 / 构建 / 全局配置 | 执行受影响的生产构建；涉及生产路由或开发能力隔离时，另运行 test:e2e:production，不能用开发服务通过代替生产验证                                                                                                     |

交付时简要报告：修改文件和行为、访问路径或组件使用方式、组件选型与必要的自行实现原因、Gallery 映射或不适用理由、数据来源、实际执行的测试及通过 / 失败结果、必要的截图 / Trace 位置、未验证项与遗留问题。缺少工具或后端时明确边界，不伪造验证；不得通过删断言、skip 或擅自更新基准掩盖失败。没有用户授权不执行 Git 提交、推送或部署。
