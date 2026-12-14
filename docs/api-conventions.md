# 接口设计规范

本文是团队私有仓库 handbook《接口设计与文档约定》的项目子集，同步日期为 2026-12-14。冲突以上游为准。项目内的智能体无法读取上游时，按本文执行，显式报告发现的冲突，不得自行裁决。

## 路径与方法

资源名用单数，路径不带版本号。只读一律用 GET，包括读取计算结果。

| 操作           | 方法与路径                                                          |
| -------------- | ------------------------------------------------------------------- |
| 列表、详情     | `GET /article`、`GET /article/{id}`                                 |
| 新增           | `POST /article`，只返回 `{id, uuid}`                                |
| 更新、删除     | `PUT /article/{id}`、`DELETE /article/{id}`                         |
| 状态流转、排序 | 用 PUT 加动作子路径，如 `/article/{id}/publish`、`/article/{id}/up` |
| 关联资源       | 对 `/article/{id}/attachment` 用 GET、POST 或 DELETE                |

## 字段

- 统一用 `snake_case`。同时返回整数 `id` 和字符串 `uuid`，路径用 `{id}`。外键同时给出编号和名称，如 `category_id`、`category_name`。
- 时间以 `_time` 结尾，用 ISO 8601 UTC，如 `2026-12-14T08:00:00Z`，展示时转本地时区。
- 布尔和状态用整数，新状态统一用 0/1，逐值说明含义。派生展示项用 `source` 区分人工（1）与自动（2），只有人工项可改删。

## 分页

列表通过查询参数筛选，如 `GET /article?category_id=11`。仅真正的子资源使用嵌套路径。

- 持续增长的列表默认 `?page=1&per_page=10`，根对象直接返回 `{page, per_page, record_count, page_count, items: []}`。
- 数量有上限的小列表不传分页参数，直接返回数组，空集为 `[]`。

## 错误

HTTP 状态码与错误体并行表意。2xx 表示成功，直接返回数据，不套壳。4xx 表示客户端错误，5xx 表示服务端错误。必填参数为空时返回 HTTP 400，错误体如 `{"errcode": 400001, "errmsg": "参数数据不能为空"}`。

### 分层与取号

- **系统级**由采用本规范的项目共享，唯一来源是 `handbook/ERROR-CODES.yaml`。含义固定，项目不得重新解释。系统保留 `400000–400999`（含未分配位置）以及 `100403`、`100404` 两个点。
- **项目级**由各项目自行定义，唯一来源是 `contracts/error-codes.yaml`。推荐从 `100001` 顺序递增，跳过所有系统保留位置和已用号码。项目级码以 `(project, errcode)` 标识，不同项目可使用相同数字，也允许语义重复。
- 新项目可自行定义错误码，推荐复用合适的系统级码。快速验证时可先借用系统级码，契约冻结前确认。历史项目无需补登记。

### 分类与使用规则

- 不按号段或类型分配数字。用 `category` 分类，取值为 `VALIDATION`、`AUTH`、`RESOURCE`、`BUSINESS`、`DEPENDENCY`、`INTERNAL`。可选的 `tags` 只用于日志和排查，如 `mysql`、`redis`、`order`，不编码到数字里。
- 项目级 `key` 用业务对象或模块前缀，如 `EQUIPMENT_NUMBER_DUPLICATE`，不用 `SQL_` 等技术前缀。
- 一码一事。新增前先查系统级表，再查项目级表，项目内同义复用已有码。已发布不得改语义，废弃时标为 `deprecated`，保留记录，永不重新分配。
- 新接口字段校验统一用 HTTP 400，`400001–400006` 均配 400，不再用 422。
- 直接请求的资源不存在时返回 HTTP 404 和 `400007`。参数引用的对象不存在时，具体操作可约定 HTTP 400 和 `400007`。未预期内部异常用 HTTP 500 和 `400008` 兜底，不暴露堆栈或内部细节。
- 前端只匹配具体 `errcode`，不得根据数字前缀或 `errmsg` 文本推断。现有前端仍将 `100404` 按会话失效处理，其系统级含义仍是已登录但无访问权限（HTTP 403）。

### 登记与契约

登记表定义码的含义，OpenAPI 限定码可以出现的位置。每个 operation 按 HTTP 状态分别约束 `errcode`，单个用 `const`，多个用 `enum`。禁止引用不限制错误码的宽泛结构，也不能让 400、404、409 共用一个合并枚举。业务触发条件写入 `contracts/modules/<domain>.md`。

项目排查文档 `docs/error-codes.md` 从项目登记表生成，表头注明「由 contracts/error-codes.yaml 生成」，禁止手改。

新增与废弃流程见[错误码与错误响应](contract-development.md#错误码与错误响应)。

## 鉴权

- 请求头为 `Authorization: Bearer {access_token}`；权限要求写在文档里，scope 名与代码保持一致。
- `POST /authorizations` 提交 `username` 和经 MD5 处理的 `password`，返回 `id`、`access_token`、`expires_in`（7200 秒）、`refresh_token`。
- 刷新和删除使用 `/authorizations/{auth_uuid}`，参数名按实现保留。各设备独立过期，不同身份分开路径命名空间。
- **鉴权族是单数规则的例外**：`/authorizations` 保持复数，这是既有实现，新项目不跟着改名。
