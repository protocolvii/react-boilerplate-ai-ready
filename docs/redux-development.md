# Redux 模块与异步接口开发

## 架构约束与适用范围

业务数据沿用 React Redux + Redux Thunk + redux-act-reducer + Immer + Reselect。新增或修改异步业务前，先按 [api-policy.json](../api-policy.json) 和[接口维护模式](contract-development.md#接口维护模式)确认维护模式，阅读本文相关章节，检查接口协议和目标模块源码。不引入第二套请求 / 状态框架，不把 UI 库的表单 API 混进 Redux。

涉及真实或 Mock 后端业务数据的模块，即使只有一个页面，也必须在所属领域维护 `api.js`、`actions.js`、`reducer.js`、`selectors.js`，并在 `src/reducers.js` 注册。页面只通过 dispatch 发起请求、通过 selector 读取服务端业务状态。禁止页面及其辅助文件直接请求业务接口、调用领域 API 或用组件局部状态替代领域服务端数据。

<a id="新增列表页必读"></a>

## 新增或修改业务模块必读

1. [判断数据归属](#先判断放在哪里)，确认是否涉及后端业务数据、是否已有领域，以及适用 `managed` 还是 `external`。
2. [理解数据流](#完整模块数据流与文件结构)，核对页面、四文件与根 reducer 的关系，避免绕过 dispatch 和 selector。
3. [选择模板](#四文件模板)，根据列表并发和清理后的响应风险选 basic 或 requestId。
4. [替换命名并裁剪操作](#文件分工与命名映射)，保留所用操作的完整命名。
5. 按[工程接入顺序](#工程接入顺序)注册领域并[接入页面](#页面如何发起和接收异步结果)，处理 dispatch 的 reject，同一错误只提示一次。
6. 按[完成清单](#ai-完成清单)运行 `npm run test:redux`，验证状态变化和实际交互。

## 例外索引

- [局部 UI、临时结果和共享状态](#先判断放在哪里)
- [URL 默认值和非法参数](#url-就是页面状态)
- [编辑回填](#详情和编辑回填)、[保存反馈](#保存关闭与成功反馈)、[删除和行操作](#删除和行操作)
- [关联子列表与跨模块复用](#选项关联子列表和跨模块)
- [普通 thunk 与多步操作](#普通-thunk-与多步操作)
- [快速切换、清理和退出](#清理退出与并发边界)
- [错误反馈与现有能力边界](#错误反馈与现有能力边界)

## 先判断放在哪里

| 场景                                           | 文件与状态归属                                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 领域列表、详情、CRUD 或跨页面共享的服务端数据  | 在领域模块维护 `api.js / actions.js / reducer.js / selectors.js`                                 |
| 同一领域增加查询或操作                         | 扩展已有模块；不是每个接口、弹窗、Tab 都另建四文件                                               |
| 上传、下载、临时签名、仅当前组件使用的短期结果 | 可在已有 api / actions 中增加普通 thunk，由调用方管理局部状态；不机械加入 reducer                |
| 表单草稿、弹窗、当前选中行                     | Hooks / React Hook Form；不把每次键入同步到 Redux                                                |
| 静态页面、Gallery 本地演示                     | 不为套模板创建 Redux 或虚构后端                                                                  |
| 多个位置同时使用不同查询的同类数据             | 明确实例 / 父实体归属，在领域内按 key 分槽，纯视图状态可各自局部管理，不能共用一个列表槽互相覆盖 |

一个模块代表业务领域，不代表单一页面。涉及后端业务数据的列表、详情和增删改必须使用领域四文件，局部短期结果才选择普通 thunk。入口页、详情和嵌套业务页可以复用同一领域 action / selector；纯视图通过 props 接收数据、loading 和事件，不偷偷发另一套请求。

## 完整模块数据流与文件结构

页面 dispatch 领域 action，异步 action 调用 API，通过 `@/utils/api` 的 request 发起请求。根 reducer 将各阶段 action 交给已注册的领域 reducer 更新状态，页面通过 useSelector 订阅 selector 的结果。列表命名依次为 `getArticleList → GET_ARTICLE_LIST → ARTICLE_GET_ARTICLE_LIST → getArticleListApi`。

```text
src/containers/Article/
  index.js       页面入口、数据装配与交互
  api.js         请求参数、endpoint、method、qs、body；返回请求 Promise
  actions.js     大写 action type、同步 action、异步 action / 少量组合 thunk
  reducer.js     声明初值，处理 REQUEST / SUCCESS / FAILURE 与清理
  selectors.js   从已注册的状态节点派生视图数据
  details.js     按需：详情视图或路由页面
  edit.js        按需：独立新增 / 编辑页面
  list.js        按需：可复用列表视图，不假设它本身是已注册路由
  schema.js      按需：表单 Zod 规则
  styles.css     按需：局部 CSS Modules
```

- 目录 PascalCase，文件沿用以上小写名称，全部业务源码为 JavaScript `.js`。先判断已有模块归属，再新增目录。

## 四文件模板

从[模板入口](templates/redux/README.md)选择一套。单一有效请求用 basic，同一列表槽可能并发或清理后需要忽略晚到响应时用 requestId。

| 场景         | 请求                                       | 操作                                               | 状态                                               | 派生数据                                               |
| ------------ | ------------------------------------------ | -------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------ |
| 普通列表     | [api.js](templates/redux/basic/api.js)     | [actions.js](templates/redux/basic/actions.js)     | [reducer.js](templates/redux/basic/reducer.js)     | [selectors.js](templates/redux/basic/selectors.js)     |
| 列表可能并发 | [api.js](templates/redux/requestId/api.js) | [actions.js](templates/redux/requestId/actions.js) | [reducer.js](templates/redux/requestId/reducer.js) | [selectors.js](templates/redux/requestId/selectors.js) |

requestId 模板只保护列表请求。详情、关联列表等若也有并发，按[并发边界](#清理退出与并发边界)分别管理请求归属。

**请求函数多行书写，不要压成一行。** endpoint、method、qs 或 body 各占一行，`dispatch` 和 `getState` 各占一行，照[模板](templates/redux/basic/api.js)写；这种写法 prettier 会原样保留，不要写成单行再指望工具去拆。

仅复制本次需要的操作。`managed` 域示例中业务成功按契约声明的 HTTP 状态码判断，响应体直接是数据。列表返回 `{ items, page, per_page, record_count, page_count }`，详情返回 `{ id, uuid, name, status, publish_time }`，新增返回 `{ id, uuid }`。更新、删除返回 204，不读取响应体。实际字段不同就在边界显式适配，不用空数组伪装协议正确。

Auth 的 `tokenId` 是会话 UUID，与 User 的 `id` 和 `uuid` 分开保存。刷新成功后同时替换两枚令牌，403 和 503 保留会话。

参数顺序是约定的一部分：

| 调用                                                  | API 实际收到                           |
| ----------------------------------------------------- | -------------------------------------- |
| `dispatch(getArticleList({ page: 1, per_page: 10 }))` | `(options, dispatch, getState)`        |
| `dispatch(getArticleDetail(id))`                      | `(id, dispatch, getState)`             |
| `dispatch(updateArticle(id, values))`                 | `(id, values, dispatch, getState)`     |
| 无业务参数的 `dispatch(getCategories())`              | 对应 API 签名为 `(dispatch, getState)` |

createActionAsync 按调用参数原样展开，末尾才附加 dispatch、getState。声明需要 options 的 action 必须传 `{}`，不能省略；给 API 写 `options = {}` 也不能修复参数错位，因为省略时第一个参数已经是 dispatch。多参数接口也不能少传中间参数。

API 只组织请求，不 Toast、不跳转、不修改 reducer。直接返回 request Promise，只有确需转换响应或额外处理时才 await；不写仅包一层 `Promise.resolve / reject` 的 try/catch。不要把 `0`、`false` 当作无过滤条件；null、空字符串与“全部”的含义按契约处理。`endpoint` 不加代理前缀 `/api`，不用 fetch、自取 token 或修改鉴权流程；请求参数与错误协议见 [业务开发指南](development.md#请求鉴权与异步错误)。

携带本地参数时显式命名，例如 `createAction(SET_SELECTED_ID, 'id')`，reducer 读取 `action.id`；不能照搬其他库的 payload 约定。不要额外定义 `_REQUEST / _SUCCESS / _FAILURE` 三套 type，也不要为普通请求重复手写三阶段 thunk。

保留嵌套三阶段 + produce 的明确写法。所有参与渲染的字段在初值声明，成功按协议逐字段更新；不把响应 body 的任意键整包写进状态。列表、详情、提交、删除、下拉选项和子列表按实际并发关系分别管理 pending；不能因为新增成功就把另一个列表请求的 loading 关掉。

- `CLEAR_ERROR` 只消费通知消息，不改变 pending、失败页面、详情或成功标记。
- `RESET_SUBMIT` 只清除本次提交结果，进入编辑 / 打开弹窗及消费结果后按需执行。
- `CLEAR_ARTICLE_LIST` 只清列表，`INIT_DATA` 重置整个领域；共享模块不要在每个子组件挂载时全部重置。
- 清理状态不等于取消请求；同一槽可能并发时按后面的 requestId 分支处理，不能认为 initData 可阻止旧响应回来。
- 默认翻页替换 items；只有明确的“加载更多”才追加，并另行处理重置、去重和页序，不能将自动 concat 当成所有列表的规则。

组合对象在 createSelector 的结果函数中构造，组件不重复拼分页字段，也不假设所有查询都用顶层 isFetching。不能用 `state.article || {}` 隐藏漏注册；按新模块初值保证数据类型。对同一状态反复调用 selector，应获得稳定的组合结果引用。

## 文件分工与命名映射

替换领域名时同时检查目录与函数中的 `Article`、注册键与根 selector 的 `article`、常量与类型前缀的 `ARTICLE`。按操作同步裁剪 API、action、reducer 分支与初值、selector 和相关导入，保留四文件。API、action、selector 优先具名导出，reducer 默认导出。普通异步使用 createActionAsync，分页用 createSelector 返回五个分页字段、isFetching 和 failed。

| 操作       | 契约 operationId | Redux action 函数 | 常量标识符         | action type 实际值         | API 函数            |
| ---------- | ---------------- | ----------------- | ------------------ | -------------------------- | ------------------- |
| 列表       | listArticles     | getArticleList    | GET_ARTICLE_LIST   | ARTICLE_GET_ARTICLE_LIST   | getArticleListApi   |
| 详情       | getArticle       | getArticleDetail  | GET_ARTICLE_DETAIL | ARTICLE_GET_ARTICLE_DETAIL | getArticleDetailApi |
| 新增       | createArticle    | createArticle     | CREATE_ARTICLE     | ARTICLE_CREATE_ARTICLE     | createArticleApi    |
| 更新       | updateArticle    | updateArticle     | UPDATE_ARTICLE     | ARTICLE_UPDATE_ARTICLE     | updateArticleApi    |
| 删除       | deleteArticle    | deleteArticle     | DELETE_ARTICLE     | ARTICLE_DELETE_ARTICLE     | deleteArticleApi    |
| 清空列表   | —                | clearArticleList  | CLEAR_ARTICLE_LIST | ARTICLE_CLEAR_ARTICLE_LIST | —                   |
| 清空错误   | —                | clearError        | CLEAR_ERROR        | ARTICLE_CLEAR_ERROR        | —                   |
| 重置提交   | —                | resetSubmit       | RESET_SUBMIT       | ARTICLE_RESET_SUBMIT       | —                   |
| 初始化领域 | —                | initData          | INIT_DATA          | ARTICLE_INIT_DATA          | —                   |

- 可以裁剪操作，已使用的操作必须保留完整命名。禁止缩写领域名或语义，如 `LIST`、`CLEAR`、`CREATE`、`EQUIPMENT_LIST`。前缀和常量重复领域名是有意设计。
- 契约与 Redux 各按本层规则命名，保留 operationId，不直接照搬为 action 名，API 函数名为 Redux action 名加 `Api`。
- 多词领域 `GasCylinder` 注册到 `gasCylinder`，前缀 `GAS_CYLINDER`。列表对应 `listGasCylinders → getGasCylinderList → GET_GAS_CYLINDER_LIST → GAS_CYLINDER_GET_GAS_CYLINDER_LIST → getGasCylinderListApi`。
- 模块内相对导入。Article 和 /article 仅为示例，`managed` 域以 [OpenAPI](../contracts/openapi.yaml) 为准，按[契约维护](contract-development.md)同步规格与 Mock。`external` 域依据已有后端接口或文档适配请求、响应和错误处理，不套用示例协议。未经用户明确要求不得修改 `api-policy.json`。
- `external` 域以已有后端接口为依据，本仓库不主动新增、修改或删除该域的契约、业务规格、错误码登记和 Vite Mock。已有资产可以保留，迁移和清理由用户另定。接口资料不足或后端不可用时说明缺口，不自行设计协议或新增 Vite Mock。可用本地测试数据做组件测试，模拟结果不能作为真实联调结论。

## 工程接入顺序

1. 先确认接口方法、路径、参数、响应数据与业务错误；扩展已有领域或为新领域建立四文件。
2. 在 `src/reducers.js` 按[注册片段](templates/redux/integration/reducers.example.js)导入 reducer 并注册 `article`，与 selector 的 `state.article` 一致；保留 auth / user 和 RESET_STATE 全树清理。
3. [页面示例](templates/redux/integration/index.js)通过 actions 发起请求、通过 selectors 读状态；按 [页面接入规范](development.md#新增页面的接入步骤) 完成 containers 导出、路由和条件性的菜单，业务页面默认 needAuth:true。
4. 仅 `managed` 域缺后端时在 `vite/mock/` 下补该业务域的路由与 handler，登记到 `vite/mock/routes.mjs`；未知接口仍应 404。Gallery 本地示例不是这些接口的 Mock。
5. 按任务测试状态机、交互与实际请求；不要因为四文件存在就声称功能已完成。

## 页面如何发起和接收异步结果

当前安装的 redux-act-reducer 行为已按源码核实：

```js
const action = await dispatch(createArticle({ name: '示例' }));
const createdId = action.success.res.body.id; // 仅在确实需要后续 ID 时读取

try {
  await dispatch(updateArticle(id, values));
} catch (rejected) {
  const cause = rejected.failure.err; // 默认 createActionAsync 的失败包装
}
```

request 返回完整 res，reducer 的 SUCCESS 读取 `action.res.body`，FAILURE 读取 `action.err`。dispatch 返回 `{ request, success }` 或 reject `{ request, failure }`，不是 res、res.body 或 Toolkit 的 payload；不要调用 `.unwrap()`。默认 action 不携带原始 args、id、qs、payload、meta 或 requestId，不能在 reducer 凭空读取 `action.id` 来标记正在删哪一行。

### URL 就是页面状态

页面状态默认放 URL，不要只存在组件 state 里。判据只有一条：**刷新之后，用户是否希望还是这一屏**。

该进 URL 的：

```
选择      当前班级 / 项目 / 课程等页面级筛选目标
筛选      已提交的搜索词、状态、标签
分页      page / per_page
视图      Tab、展开的子列表、图表粒度（按月 / 按周）
时间范围  本学年 / 本学期 / 自定义区间
```

不该进 URL 的：弹窗开关、行勾选、表单草稿、编辑器里的临时内容——这些刷新后本来就该消失。

**读写只用 React Router 的 `useSearchParams`。** 不要再封一层读 query 的工具：自封装的读取拿的是 `location.search` 快照，路由变化不会触发重渲染，也没有写入能力，最后仍要回到 `setSearchParams`，等于同一份逻辑维护两遍。

四个容易漏的时机：

1. **异步默认值** —— 选项列表是异步来的，“实际生效项”要等数据回来才知道。等数据到了再写 URL；URL 里已有合法值时，加载期间不要清掉它。
2. **非法值纠正** —— URL 里的 id 不存在或无权访问时，回落第一个可用值并**改写 URL**，不要让地址栏和页面内容不一致。
3. **父级切换清子级** —— 切父级（班级、项目）要同时清掉下级选择与搜索词，URL 参数一并移除。
4. **单一触发点** —— URL 驱动时 effect 监听解析后的条件，交互事件只改 URL；不要让 effect 和按钮 handler 同时发相同请求。

列表页在此基础上：

- 常规可返回 / 分享的路由列表优先将已提交条件、page、per_page 放 URL，使用 React Router 7 的 useSearchParams / useNavigate；输入草稿与已提交条件分开。
- 从 URL 解析数字、枚举和布尔，校验异常值；搜索及修改每页数量从第 1 页开始。翻页保留全部已提交筛选，不把尚未提交的输入当成查询。
- 选择一个请求触发点：URL 驱动时 effect 监听解析后的条件，事件只更新 URL；局部状态驱动时使用一个明确的加载入口。不要 URL effect 与按钮 handler 同时发相同查询。
- 初次加载、失败、空、成功分别展示；失败时不把上一查询的数据当作新结果。通知清除后仍保留 listFailed，可再次重试。
- 同时需要总览列表与关联列表时，后者独立维护 items、分页、isFetching、failed；不要改动主列表的 page / total。

URL 驱动的核心片段如下；它是模块页面中的流程片段，不是完整页面：

```js
const [params, setParams] = useSearchParams();
const positiveInteger = (value, fallback) => (Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : fallback);
const page = positiveInteger(params.get('page'), 1);
const perPage = positiveInteger(params.get('per_page'), 10);
const name = params.get('name') || '';
const status = params.get('status');

useEffect(() => {
  dispatch(getArticleList({ page, per_page: perPage, name, status })).catch(() => {});
}, [dispatch, page, perPage, name, status]);

const changePage = (nextPage, nextSize) =>
  setParams(previous => {
    const next = new URLSearchParams(previous);
    next.set('page', String(nextSize === perPage ? nextPage : 1));
    next.set('per_page', String(nextSize));
    return next;
  });
```

数字合法还不等于业务合法；每页条数、状态枚举和“全部”的含义按接口及 UI 选项进一步约束。无需返回状态的简单列表可用本地 appliedQuery，保留同样的搜索 / 翻页规则。单纯分页和搜索不强制用 React Hook Form。

### 详情和编辑回填

路由 useParams 读取 id，验证后再请求。进入新详情清掉旧实体的显示状态；请求完成前展示 loading，失败展示可重试页面，不先露出上一条记录。只有当前实体 ID 与路由一致、详情加载成功后才向 RHF `reset(record)` 回填；id 比较按协议归一化类型，依赖变化包括 id / 对应数据，不能只写空依赖数组。

不要每次列表刷新、选项载入或 render 都 reset 表单覆盖用户输入。切换编辑对象时明确丢弃 / 保留草稿；由列表打开的编辑弹窗可按业务直接用已有完整记录，字段不全才请求详情。接口和表单的类型转换与固定错误行见 [表单开发](form-development.md)。

### 保存、关闭与成功反馈

默认推荐在提交 handler await 成功后处理一次成功反馈、关闭 / 导航及刷新；接口失败交给 reducer 错误状态和统一 effect，不清空表单，也不关闭弹窗。

```js
const save = async values => {
  try {
    await dispatch(id ? updateArticle(id, values) : createArticle(values));
  } catch {
    return; // reducer 与错误 effect 负责反馈；RHF 输入保持原状
  }
  toast.success('保存成功');
  dispatch(resetSubmit());
  closeEditor();
  dispatch(getArticleList(appliedQuery)).catch(() => {});
};
```

RHF 提交 handler 必须返回 / await 这段 Promise，按钮结合 isSubmitting / selectSubmitting 禁用并防重入。保存成功后再关闭；列表刷新失败属于刷新失败，不把已经保存的记录说成未保存。

已有模块若使用 optSuccess / editSuccess + effect，可以继续该模式，但必须与 await 成功处理二选一：进入时重置标记、记录“本组件确实发起过提交”、消费后清除。仅在进入 effect 里 reset 不足以防止同次挂载的另一个 effect 读到上次的 true；不要据此立即跳转。新模块不为同一保存额外维护多组同义成功标记。

### 删除和行操作

- 使用 ConfirmDialog；回调返回真实异步 Promise。失败继续 reject，不在 catch 中 resolve 假装完成；onConfirm 未成功不能提前移除行或关闭对话框。
- 删除成功后按当前已提交条件刷新。用当前查询成功响应的 `page_count` 确定最后有效页，空集按第 1 页处理。当前页越界时，保留已提交的筛选条件和 `per_page`，替换 URL 页码，由 effect 重查；未越界则保留当前页。不要用删除前的 `items.length` 推断目标页，也不要让旧响应触发回退。
- 行 ID / 弹窗目标通常属于页面局部状态；库默认 REQUEST 没有 id。若业务要同时执行多行操作，再按 id 独立管理状态，不用单一 deleting boolean 假装支持并发。
- 当前 ConfirmDialog 失败时内置通用重试提示。配合 Redux 统一错误 Toast 时不要在回调 catch 中再 Toast；如果只需要对话框本地错误反馈，可使用下面的普通 thunk 分支，避免为一次确认维护全局错误通知。

### 选项、关联子列表和跨模块

优先复用已有领域的 action / selector，例如详情中的关联资源使用其领域请求，不复制 API 到每个嵌套目录。模块的 clearError 只对应自己的错误节点，不能将其他模块的错误清到错误位置。

选项独立加载，后端失败不能伪装为“没有选项”。父级变化先清空不再适用的子级值，再请求子级选项；已提交搜索条件和编辑草稿不能共享同一个正在变化的父级状态。并行的搜索栏 / 编辑弹窗、两个实体 Tab 若需要不同选项，使用按 parentId / instanceKey 分槽的缓存；不要让同一个全局 options 数组交替覆盖。

## 普通 thunk 与多步操作

只需要临时响应，不需要保存到 Redux 时，可以使用同一 api.js 的函数，通过普通 thunk 注入 dispatch / getState：

```js
// actions.js；例如已有 deleteArticleApi，但本次确认只由组件管理 pending / 失败。
export const deleteArticleOnce = id => (dispatch, getState) => deleteArticleApi(id, dispatch, getState);
```

`dispatch(deleteArticleOnce(id))` 直接 resolve res、reject 原始 err；不产生三阶段 action，也不会写入模块 error。不能把它与 createActionAsync 的返回包装混淆。此时调用方自己处理成功、失败和 pending；需要统一消息时用 getErrorMessage，不能期待 reducer 错误 effect 自动弹提示。

上传 / 下载 / 临时链接沿用同一注入方式，参数、Content-Type 和返回类型以现有请求封装和接口为准。不要机械复制参考项目的上传头或业务地址。

创建实体再上传附件时，createActionAsync 成功取 `action.success.res.body.id`，后续普通 thunk 则取直接 res。创建成功、附件失败是部分成功：保留已创建 ID、告知可重试上传，不能再次创建实体，也不能用空 catch 吞掉上传失败。互不依赖的请求按需并行，依赖 ID 的操作必须顺序执行。

## 清理、退出与并发边界

普通模板适用于一个状态槽只有一份有效请求的基础流程。快速搜索、连续翻页、详情 A → B、父级选项切换或离开后重入，都可能产生旧响应覆盖新结果；遇到这些触发条件应补充请求归属保护。

- 不用 `if (isFetching) return` 阻止新的搜索，也不只在组件里 ignore 通知；旧响应仍可能写进 reducer。
- 默认 createActionAsync 的三阶段 action 没有 args / requestId。需要 reducer 判断新旧时，在对应模块用少量普通 thunk 显式派发同 type、subType，并给 REQUEST / SUCCESS / FAILURE 都附加 requestId；保持相同 Promise 返回约定便于调用方复用。
- REQUEST 保存最新 requestId；SUCCESS 和 FAILURE 在修改数据、pending、失败或通知之前先比较，过期 action 返回原 state。子列表 / 不同 key 分别比较自己的 requestId。
- 清理 / 切换实体时一并清空所属 requestId，避免旧请求清掉新 pending 或带来过期错误。后台请求取消是否支持需确认 request 的真实能力；不假设现有 Promise 带 abort。
- 所有模块通过现有 RESET_STATE 在退出时恢复初值。退出后的在途请求也可能返回，不能只依赖重置：会话敏感或需严格隔离的模块应同时核对请求归属 / 会话代次，不擅自更改公共鉴权来掩盖业务竞态。

不为普通请求统一搭建新的并发平台。只在需要的模块补足上述机制，并对逆序成功和逆序失败编写测试；若尚未实现，交付时说明不能承诺快速切换下的数据一致性。

## 错误反馈与现有能力边界

- 普通三阶段失败：reducer 用 getErrorMessage(action.err)，页面 effect Toast 一次并 clearError；列表 / 详情失败标记独立保留。初次进入清理过期通知，不能在 render Toast。
- 普通 thunk：由调用方处理原始错误，不能套 `.failure.err`。第三方或表单逻辑的错误同样按其实际形状处理。
- 服务器字段错误只有在接口和 request 实际传递时才能映射。当前 request 的业务错误标准化仅保留 status、statusText、errcode、errmsg；不要凭空解构 field_errors。确需字段级协议时先确认公共封装的适配范围和测试，再按 [表单规范](form-development.md#服务器错误) 映射已知字段，不绕过 request 重写鉴权。
- 参考项目中“清错误顺便重置 loading / 成功”、统一 isFetching 控制所有操作、整包遍历 body 写状态、未 catch 的 dispatch、失败后仍 resolve、旧路由与 Ant Design API 均不作为新模块模板。
- GettingStarted 是不需要接口状态的使用向导页，不创建 Redux 模块；新业务按本文和实际契约开发，不为统一写法重构现有鉴权流程。

## AI 完成清单

| 环节     | 核对                                                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 文件     | 领域正确，四文件齐全，命名一致，UI 草稿没有无意义进入 Redux                                                                    |
| 接口     | `managed` 对照 `contracts/openapi.yaml`，`external` 对照已有后端接口资料，核对方法、路径、参数顺序、0 / false / 空值及请求响应 |
| 状态     | 初值完整，三个阶段结束 pending，列表 / 详情 / 提交互不混用，响应显式赋值                                                       |
| 页面     | 注册 reducer / selector 对齐，路由与菜单按需接入，加载 / 失败 / 空 / 重试具备                                                  |
| 操作     | 处理 reject，成功反馈只处理一次，保存失败保留输入，删除后保留查询并修正页码                                                    |
| 生命周期 | 进入 / 切换 / 关闭的清理范围明确，旧成功不触发跳转，并发时防过期响应                                                           |
| 机检     | 运行 `npm run test:redux`，修复错误并核查警告                                                                                  |
| 验证     | 相关 reducer / selector / API 参数测试；重要流程 Playwright，缺后端时仅 `managed` 域补同协议 Mock，`external` 域说明验证缺口   |

测试沿用现有 Vitest 配置与 Vite 别名；当前 redux-act-reducer 解析到安装包的 src，不另建一套模块解析或增补无关工具依赖。

按 [任务收尾检查](development.md#任务收尾检查) 执行适用检查。重点测试成功、失败、空数据、重复提交、返回列表条件保持、详情回填和实际存在的竞态；不只用静态源码检查证明行为正确。不默认 Git 提交或推送。
