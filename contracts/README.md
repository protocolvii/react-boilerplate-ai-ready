# 接口契约

先读 [api-policy.json](../api-policy.json)，按[接口维护模式](../docs/contract-development.md#接口维护模式)逐域判断。未经用户明确要求不得修改 `api-policy.json`。

`external` 域以已有后端接口为依据，本仓库不主动新增、修改或删除该域的契约、业务规格、错误码登记和 Vite Mock。已有资产可以保留，迁移和清理由用户另定。接口资料不足或后端不可用时说明缺口，不自行设计协议或新增 Vite Mock。可用本地测试数据做组件测试，模拟结果不能作为真实联调结论。

整份契约当前为草稿（draft）。以下起草、登记与生成步骤仅适用于 `managed` 域，由前端在开发页面时同步起草。
请求与响应结构以 `openapi.yaml` 为准，业务规则放在 `modules/`。
[来源声明](CONTRACT.yaml)保持 `origin`，版本与 OpenAPI 一致。登录和刷新直接返回会话，当前用户直接返回用户对象，注销和改密返回 204 空体。错误体仅含 `errcode`、`errmsg`，各操作按 HTTP 状态限定错误码。详见[会话规则](modules/auth.md)和[请求示例](examples/auth.md)。

当前同步范围为 login、refresh、logout、current、changePassword。下游全量路由检查还要求 ready，健康检查未收录在这五个操作中。

## 错误码目录约定

- `contracts/error-codes.yaml` 是项目级唯一登记表，业务失败一律登记在这里。
- `contracts/system-error-codes.yaml` 是由团队规范同步的系统级只读快照。
- `docs/error-codes.md` 是排查用生成物，禁止手改。更新登记表或同步快照后运行 `npm run error-codes:build`，用 `npm run error-codes:check` 检查是否同步。
- `contracts/openapi.yaml` 按操作和状态限定允许的码，`contracts/modules/<domain>.md` 记录触发条件。详见[错误码与错误响应](../docs/contract-development.md#错误码与错误响应)。

## 契约检查

接口变更运行 `npm run check:api-policy`。存量契约和 Mock 仍须双向匹配。

预留命令名为 `contract:lint`、`contract:check` 和 `contract:diff`。
第一版只实现检查功能（check），当前运行入口为 `npm run test:contract`。
