本文件由 contracts/error-codes.yaml 生成，不要手改。生成命令为 `npm run error-codes:build`。

# 错误码

## 项目级

<!-- prettier-ignore -->
| errcode | key | 含义 | HTTP | category | 触发条件 | status |
| --- | --- | --- | --- | --- | --- | --- |
| 100301 | PASSWORD_MISMATCH | 新密码和确认密码不一致 | 400 | AUTH | — | active |
| 100400 | INVALID_LOGIN | 账号或密码不正确 | 400 | AUTH | — | active |
| 100401 | DISABLED | 账号已禁用 | 403 | AUTH | — | active |
| 100407 | OLD_PASSWORD | 原密码错误 | 400 | AUTH | — | active |

## 系统级（本项目可能使用）

以下内容来自只读快照 `contracts/system-error-codes.yaml`。业务失败一律使用项目级码，不得用系统级码代替。

<!-- prettier-ignore -->
| errcode | key | 含义 | HTTP | category | status |
| --- | --- | --- | --- | --- | --- |
| 100403 | UNAUTHORIZED | 未登录、凭证无效或会话失效 | 401 | AUTH | active |
| 100404 | FORBIDDEN | 已登录但无访问权限 | 403 | AUTH | active |
| 400001 | PARAM_REQUIRED | 必填参数缺失或为空 | 400 | VALIDATION | active |
| 400002 | PARAM_INVALID | 参数类型错误 | 400 | VALIDATION | active |
| 400003 | PARAM_OUT_OF_RANGE | 参数取值不合法（范围、枚举、常量、倍数、重复项） | 400 | VALIDATION | active |
| 400004 | PARAM_FORMAT_INVALID | 参数格式错误 | 400 | VALIDATION | active |
| 400005 | PARAM_LENGTH_INVALID | 参数长度或数量不符合要求（长度、元素数、属性数） | 400 | VALIDATION | active |
| 400006 | INVALID_JSON | 请求体不是有效 JSON | 400 | VALIDATION | active |
| 400007 | NOT_FOUND | 请求的资源或数据不存在 | 404 | RESOURCE | active |
| 400008 | INTERNAL_ERROR | 服务端内部错误（不暴露堆栈与内部细节） | 500 | INTERNAL | active |
| 400009 | PARAM_UNKNOWN | 存在未定义或禁止的参数 | 400 | VALIDATION | active |
| 400010 | PARAM_STRUCTURE_INVALID | 参数结构或组合不符合要求 | 400 | VALIDATION | active |
| 400011 | PAYLOAD_TOO_LARGE | 请求体超过大小限制 | 413 | VALIDATION | active |
| 400012 | UNSUPPORTED_MEDIA_TYPE | 不支持的 Content-Type | 415 | VALIDATION | active |
| 400013 | SERVICE_UNAVAILABLE | 依赖服务不可用，实例暂不能处理业务 | 503 | DEPENDENCY | active |
