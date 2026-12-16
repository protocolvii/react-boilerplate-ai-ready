# 在项目中维护接口契约

## 接口维护模式

先读根目录 [api-policy.json](../api-policy.json)。OpenAPI operation 的第一个 tag 是业务域，例如「鉴权」「用户」。按域名精确匹配 `domains`，未命中时采用项目的 `defaultMode`。两处模式只接受下表中的值。尚无操作时从已有后端资料确认域名。

| 模式       | 接口依据                  | 本仓库维护范围                                                                                                                           |
| ---------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `managed`  | 仓库内 OpenAPI 与业务规格 | 同步维护契约、规格、错误码登记、Vite Mock、页面和测试                                                                                    |
| `external` | 已有后端接口或文档        | 以已有后端接口为依据，本仓库不主动新增、修改或删除该域的契约、业务规格、错误码登记和 Vite Mock。已有资产可以保留，迁移和清理由用户另定。 |

**整个项目重构，全部沿用已有后端**

```json
{ "defaultMode": "external", "domains": {} }
```

**大部分沿用已有后端，仅设备管理由本仓库维护**

```json
{ "defaultMode": "external", "domains": { "设备管理": "managed" } }
```

**新项目默认维护契约，仅设备分类沿用已有后端**

```json
{ "defaultMode": "managed", "domains": { "设备分类": "external" } }
```

未经用户明确要求不得修改 `api-policy.json`。切换前列出受影响的操作、路由和冻结范围。

- `external` → `managed` 时按已有后端整理契约与规格，真实后端行为优先，记录文档差异并补齐 Mock 和测试。
- `managed` → `external` 时保留已有资料和冻结状态，无需先清理。

`external` 域接口资料不足或后端不可用时说明缺口，不自行设计协议或新增 Vite Mock。可用本地测试数据做组件测试，模拟结果不能作为真实联调结论。

### 检查范围

运行 `npm run check:api-policy` 校验配置、首个 tag 和每条 Mock 路由的 `operationId`。存量不因模式报错。`npm run test:contract` 仍要求非空契约，并双向核对所有操作和路由。

- 有 `external` 域时，使用本地 `git merge-base origin/main HEAD` 为基线，通过 `git diff` 比较到当前工作区，检查 `contracts/` 和 `vite/mock/` 中新增、修改或类型变化的文件，另用 `git ls-files --others --exclude-standard` 收集未忽略的新文件。覆盖分支提交、暂存和未暂存的合并结果，重命名按新路径检查。仅排除维护说明 `contracts/README.md`。删除不在自动检查范围内，仍须遵守维护策略。
- 本地检查前更新 `origin/main`，PR 环境需拉取目标分支及足够的历史。找不到共同祖先时检查失败，不自动联网。全为 `managed` 时不依赖 Git 基线。
- 混合模式下，OpenAPI 取变化操作的新旧首个 tag，Mock 模块按文件中直接声明的 `operationId` 关联操作，同一模块涉及多个域时任一为 `external` 即拦截。无法关联时按去掉扩展名的文件名匹配域（如 `contracts/modules/设备管理.md`），未命中使用默认模式。共享 schema、错误码表和动态路由的归属仍需人工核对。

以下流程仅适用于 `managed` 域。前端在做页面和编写 Mock 时同步起草契约。先按[接口设计规范](api-conventions.md)确定路径、字段和枚举，原型收敛后用 [refine-contract](../.agents/skills/refine-contract/SKILL.md) 沿用户操作审查业务规则。准备交后端时先只读报告缺口，不自动冻结。

## 目录与所有权

首次建约时使用以下结构。

```text
contracts/
  CONTRACT.yaml  角色声明，前端项目写 mode: origin
  README.md      整份契约的状态、维护责任与通用错误
  system-error-codes.yaml  系统级只读快照
  error-codes.yaml  项目级错误码登记表
  openapi.yaml   接口清单、请求与响应结构
  modules/       每个业务域一份业务规格，如 article.md
  examples/      请求与响应样例
```

第一版只维护一份 `openapi.yaml`。接口增多后，先明确各域路径和共享结构的所有权及变更确认人，再拆文件。

## 接口与响应

采用 OpenAPI 3.1.1。`servers` 指向 `/api`，`paths` 只写业务路径，不含 `/api` 或版本号。按 `tags` 分块，每个业务域一个标签。`operationId` 全局唯一，用动词加名词的小驼峰，如 `listArticles`、`createArticle`、`updateArticle`、`deleteArticle`。

业务成功按操作声明的 HTTP 状态码判断。成功响应无壳，查询直接返回数据，新增返回 `{id, uuid}`，更新、删除返回 204，无响应体，响应定义省略 `content`。必须返回数据的 PUT 不受此限，例如刷新令牌要返回新的 access_token 与 refresh_token。现有鉴权接口保留历史协议，录入契约时在对应操作标注 `x-legacy: true`。

### 结构约束与示例

数据结构全部定义在 `components/schemas`，通过文档内 `$ref` 引用。只用 JSON Schema 2020-12 的子集。

- 必填字段显式列入 `required`。允许空值写 `type: [string, "null"]`，不用 `nullable`。必填且可空表示键必须存在。
- 核心请求与响应对象写 `additionalProperties: false`。除 `example` 外不写自定义关键字。历史标记只放在操作上。
- 金额明确单位和类型，如以分为单位的整数。时间用 `string` 加 `format: date-time`，按 UTC 传输。

以下骨架中，列表响应引用分页对象，列表项与详情共用完整的文章对象。

```yaml
openapi: 3.1.1
info: { title: 文章接口, version: '1.0.0' }
servers: [{ url: /api }]
tags: [{ name: article }]
paths:
  /article:
    get:
      tags: [article]
      operationId: listArticles
      parameters:
        - name: page
          in: query
          schema: { $ref: '#/components/schemas/Page' }
        - name: per_page
          in: query
          schema: { $ref: '#/components/schemas/PageSize' }
      responses:
        '200':
          description: 文章列表
          content:
            application/json:
              schema: { $ref: '#/components/schemas/ArticleList' }
components:
  schemas:
    Page: { type: integer, minimum: 1, default: 1 }
    PageSize: { type: integer, minimum: 1, default: 10 }
    ArticleList:
      type: object
      additionalProperties: false
      required: [page, per_page, record_count, page_count, items]
      properties:
        page: { $ref: '#/components/schemas/Page' }
        per_page: { $ref: '#/components/schemas/PageSize' }
        record_count: { type: integer, minimum: 0 }
        page_count: { type: integer, minimum: 0 }
        items:
          type: array
          items: { $ref: '#/components/schemas/Article' }
    Article:
      type: object
      additionalProperties: false
      required: [id, uuid, name, status, publish_time]
      properties:
        id: { type: integer }
        uuid: { type: string, format: uuid }
        name: { type: string }
        status: { type: integer, enum: [0, 1], description: 0 草稿，1 已发布 }
        publish_time: { type: [string, 'null'], format: date-time }
```

## 错误码与错误响应

根据错误来源选择登记表，详见[接口设计规范](api-conventions.md#错误)。系统级查由团队规范同步的只读快照 `contracts/system-error-codes.yaml`，业务失败一律查项目级 `contracts/error-codes.yaml`。项目级条目可用 `trigger` 简述触发条件，详细规则写入模块文档。

删除文章接口的 HTTP 404 使用项目级码 `ARTICLE_NOT_FOUND`，因为「文章不存在」属于业务失败。`400007` 仅用于框架层请求的目标资源本身不存在。

```yaml
errors:
  - errcode: 100001
    key: ARTICLE_NOT_FOUND
    meaning: 文章不存在
    http: 404
    category: RESOURCE
    tags: [article]
    status: active
  - errcode: 100002
    key: ARTICLE_DELETE_BLOCKED
    meaning: 已发布的文章禁止删除
    http: 409
    category: BUSINESS
    tags: [article]
    status: active
```

登记表定义含义。OpenAPI 按 operation 和 HTTP 状态限定允许的码。下面是 `DELETE /article/{id}` 的错误响应片段。路径参数类型或范围错误共用 400，在该状态内用 `enum`。404 和 409 各只有一个码，用 `const`。不得跨状态合并枚举或引用未限定 `errcode` 的错误结构。

```yaml
paths:
  /article/{id}:
    delete:
      operationId: deleteArticle
      responses:
        '400':
          description: 文章编号类型错误或越界
          content:
            application/json:
              schema: { $ref: '#/components/schemas/DeleteArticleInvalidId' }
        '404':
          description: 文章不存在
          content:
            application/json:
              schema: { $ref: '#/components/schemas/DeleteArticleNotFound' }
        '409':
          description: 已发布的文章禁止删除
          content:
            application/json:
              schema: { $ref: '#/components/schemas/DeleteArticleBlocked' }
components:
  schemas:
    DeleteArticleInvalidId:
      type: object
      additionalProperties: false
      required: [errcode, errmsg]
      properties:
        errcode: { type: integer, enum: [400002, 400003] }
        errmsg: { type: string }
    DeleteArticleNotFound:
      type: object
      additionalProperties: false
      required: [errcode, errmsg]
      properties:
        errcode: { type: integer, const: 100001 }
        errmsg: { type: string }
    DeleteArticleBlocked:
      type: object
      additionalProperties: false
      required: [errcode, errmsg]
      properties:
        errcode: { type: integer, const: 100002 }
        errmsg: { type: string }
```

### 新增与废弃

1. 描述触发条件、预期 HTTP 状态和调用方处理方式。按错误来源查对应层的登记表，同层同义共用已有码。
2. 确需新增项目级码时，推荐从 `100001` 顺序取号，跳过系统保留位置和已用号码。确定业务 `key`，写入项目登记表。
3. 更新 OpenAPI 对应操作，再更新 `contracts/modules/<domain>.md` 的触发条件、模拟响应和用例。
4. 后端实现后进行契约检查，随契约合并请求评审，无需架构师逐号批准。系统级新增须另提方案，由公共规范维护者批准，禁止自动扩充。
5. 已发布不得改义。废弃时将 `status` 改为 `deprecated`，保留原记录，永不重新分配。

登记表或快照变更后运行 `npm run error-codes:build` 生成 `docs/error-codes.md`，禁止手改。`npm run error-codes:check` 使用 `--check` 比较生成结果与磁盘文件，已接入 `npm test`。

`npm run test:contract` 检查错误响应中 `const` 和 `enum` 的码是否已登记。仅 `x-legacy: true` 的操作豁免登记检查。所有操作的实际响应仍须符合对应 HTTP 状态的 schema。

## 起草与模式选择

起草前先查[契约默认规则](contract-defaults.md)，按[模式选型](contract-defaults.md#如何选择契约模式)识别业务对象和相关操作。建议在「业务范围与关联 operationId」中写明所用模式，如「契约模式：树形目录」。命中默认时直接采用，把具体规则写进规格对应章节，不能只引用默认文档。用以下九节检查完整性。

## 业务规格模板

在 `contracts/modules/` 下固定使用以下九节。不要复制字段表，字段形状以 `openapi.yaml` 为准。

```markdown
## 业务范围与关联 operationId

列出业务边界和所用操作。

## 角色与权限及数据范围

说明谁能对哪些记录执行操作。

## 状态流转与前置条件

列出允许的起止状态及操作条件。

## 查询排序分页语义

说明筛选组合、默认排序、同值顺序和越界处理。

## 字段间约束与空值语义

说明联动条件，区分省略、空值与空字符串。

## 并发与重复提交及幂等

说明并发冲突、重复请求和重试结果。

## 错误码触发条件

对应业务条件、状态码和错误码。

## Mock 行为与边界

写明数据变化、空集、异常场景和模拟限制。

## 未决问题与变更记录

记录待确认事项、日期、结论与影响范围。
```

## 状态与编辑规则

在 `contracts/README.md` 只记录整份契约的一个状态，不按操作分别标记。

1. **草稿（draft）**。原型期可自由调整，同步更新页面请求、契约与 Mock。
2. **冻结（frozen）**。落实已确认规则并补齐业务规格。仅在用户明确要求且满足 [refine-contract 的冻结条件](../.agents/skills/refine-contract/SKILL.md#5-核对冻结条件并记录)时，更新整份契约的状态与日期，记录结论并运行 `npm test`。
3. **局部重入**。冻结后需变更时，先列出影响范围并确认，只开放相关内容，其余保持冻结。对照冻结基线核对变更，记录结论，按上述条件恢复冻结。

修改前先读现有路径、操作和引用的组件，优先复用。按业务域局部打补丁，禁止根据当前页面重建整份文件或无关地重排全文。

每次与上一次提交比较操作清单，按方法、路径和 `operationId` 核对。逐项列出删除、重命名（前后名称）和对已冻结操作的改动。修改共享结构时沿引用链列出受影响的其他操作。交付报告写明新增或修改的 `operationId`、契约状态和未决问题。

## 校验范围

当前只有 `npm run test:contract`，已纳入 `npm test`。`contract:lint` 和 `contract:diff` 仅为预留命令名。

1. **契约结构**。每个操作的 `operationId` 必须非空且唯一，路径模板中的参数必须声明为必填，每个操作至少声明一个具体的 2xx 成功响应或 `2XX`。检查所有以 `#/` 开头的内部 `$ref` 能否解析。
2. **Mock 路由**。按 `operationId` 双向核对契约操作与全部 Mock 路由，并检查 HTTP 方法和路径模板是否一致。
3. **Mock 响应**。启动本地 Mock 服务，按已有鉴权和用户用例发送 HTTP 请求，核对预期状态码。按实际状态码、状态码范围、`default` 的顺序匹配响应定义，用 Ajv 校验 JSON 响应体。对于 204，校验器要求响应体为 `undefined` 且契约不声明 `content`。当前请求用例未触发 204，且请求助手遇到 204 会直接传入 `undefined`，不检查原始响应体。
4. **项目级登记表**。`errcode` 为正安全整数，不得占用 `400000–400999`、`100403`、`100404`。`key` 用大写字母开头，各段由大写字母或数字组成，段间用单个下划线连接。号码和 key 各自唯一，均不得与系统快照冲突。`meaning` 为非空字符串，`http` 为 400–599 的整数，`category` 限[接口设计规范](api-conventions.md#错误)中的六类，`status` 限 `active` 或 `deprecated`。`trigger`（非空字符串）和 `tags`（非空字符串组成的数组）均可省略。
5. **错误响应**。每个 4xx、5xx 错误响应都要有非空 `content`，每种媒体类型都要有对象 schema，在 `properties` 中声明 `errcode` 并将其列入 `required`。非历史操作必须逐个声明具体 HTTP 状态，禁止 `4XX`、`5XX` 和 `default`，因为这些响应无法唯一对应登记的 HTTP 状态。每个允许的码都必须已登记且 `http` 与响应状态一致。
   - 用 `const` 或 `enum` 限定非空整数集合。支持内部 `$ref` 和 `allOf`，例如由公共基类声明必填整数，再由操作限定枚举。多处限定取交集。响应对象或错误码上的 `anyOf`、`oneOf`、`not` 和条件分支须改写为受支持的结构。
   - 只有显式 `x-legacy: true` 豁免逐状态限定和登记匹配。仍检查错误响应形状，实际 Mock 响应仍须通过对应 schema 的校验。

测试尚未自动验证页面实际发出的请求是否符合契约。存在 Mock 路由也不代表已有成功或失败用例。测试通过后仍需核对页面请求，并逐个操作确认用例覆盖范围。

不生成 SDK 或请求代码，不自动生成 Mock 行为，不建立独立契约标准仓库，不自研 DSL，不做完整的破坏性变更分析。
