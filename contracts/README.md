# 接口契约

整份契约当前为草稿（draft），由前端在开发页面时同步起草。
请求与响应结构以 `openapi.yaml` 为准，业务规则放在 `modules/`。
历史接口的错误体只含 `errcode` 和 `errmsg`，400 对应 400，401 对应 100403。

## 错误码目录约定

- `contracts/error-codes.yaml` 是项目级唯一登记表，首次新增项目级码时建立。系统级定义只维护在 `handbook/ERROR-CODES.yaml`，项目内不复制。
- `docs/error-codes.md` 是排查用生成物，表头注明「由 contracts/error-codes.yaml 生成」，禁止手改。
- `contracts/openapi.yaml` 按操作和状态限定允许的码，`contracts/modules/<domain>.md` 记录触发条件。详见[错误码与错误响应](../docs/contract-development.md#错误码与错误响应)。

## 契约检查

预留命令名为 `contract:lint`、`contract:check` 和 `contract:diff`。
第一版只实现检查功能（check），当前运行入口为 `npm run test:contract`。
