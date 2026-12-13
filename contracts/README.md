# 接口契约

整份契约当前为草稿（draft），由前端在开发页面时同步起草。
请求与响应结构以 `openapi.yaml` 为准，业务规则放在 `modules/`。
历史接口的错误体只含 `errcode` 和 `errmsg`，400 对应 400，401 对应 100403。

预留命令名为 `contract:lint`、`contract:check` 和 `contract:diff`。
第一版只实现检查功能（check），当前运行入口为 `npm run test:contract`。
