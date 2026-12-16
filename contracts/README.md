# 接口契约

整份契约已冻结（frozen），冻结日期为 2026-12-16。
请求与响应结构以 `openapi.yaml` 为准，业务规则放在 `modules/`。
历史接口的错误体只含 `errcode` 和 `errmsg`，400 对应 400，401 对应 100403。

## 错误码目录约定

- `contracts/error-codes.yaml` 是项目级唯一登记表，业务失败一律登记在这里。
- `contracts/system-error-codes.yaml` 是由团队规范同步的系统级只读快照。
- `docs/error-codes.md` 是排查用生成物，禁止手改。更新登记表或同步快照后运行 `npm run error-codes:build`，用 `npm run error-codes:check` 检查是否同步。
- `contracts/openapi.yaml` 按操作和状态限定允许的码，`contracts/modules/<domain>.md` 记录触发条件。详见[错误码与错误响应](../docs/contract-development.md#错误码与错误响应)。

## 契约检查

预留命令名为 `contract:lint`、`contract:check` 和 `contract:diff`。
第一版只实现检查功能（check），当前运行入口为 `npm run test:contract`。
