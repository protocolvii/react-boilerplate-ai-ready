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

2xx 成功直接返回数据，不套壳。4xx 表示客户端错误，5xx 表示服务端错误。错误体如 `{"errcode":400001,"errmsg":"参数数据不能为空"}`。

业务码沿六位 `4xxxxx` 编排。400001 至 400007 依次表示必填、类型、越界、格式、长度、非 JSON、不存在。通用错误统一说明，各操作只补充特有触发条件。

## 鉴权

- 请求头为 `Authorization: Bearer {access_token}`；权限要求写在文档里，scope 名与代码保持一致。
- `POST /authorizations` 提交 `username` 和经 MD5 处理的 `password`，返回 `id`、`access_token`、`expires_in`（7200 秒）、`refresh_token`。
- 刷新和删除使用 `/authorizations/{auth_uuid}`，参数名按实现保留。各设备独立过期，不同身份分开路径命名空间。
- **鉴权族是单数规则的例外**：`/authorizations` 保持复数，这是既有实现，新项目不跟着改名。
