本文件由 contracts/error-codes.yaml 生成，不要手改。生成命令为 `npm run error-codes:build`。

# 错误码

## 项目级

<!-- prettier-ignore -->
| errcode | key | 含义 | HTTP | category | 触发条件 | status |
| --- | --- | --- | --- | --- | --- | --- |
| 100001 | EQUIPMENT_NOT_FOUND | 设备不存在 | 404 | RESOURCE | 编辑或删除不存在或已软删的设备 | active |
| 100002 | EQUIPMENT_NUMBER_DUPLICATE | 设备编号已存在 | 409 | BUSINESS | 新增或编辑时编号与其他设备重复（忽略大小写、保留前导零） | active |
| 100003 | EQUIPMENT_INSPECTION_IN_PROGRESS | 设备检测中，禁止修改或删除 | 409 | BUSINESS | 对正在检测的设备执行编辑、状态切换或删除 | active |

## 系统级（本项目可能使用）

以下内容来自只读快照 `contracts/system-error-codes.yaml`。业务失败一律使用项目级码，不得用系统级码代替。

<!-- prettier-ignore -->
| errcode | key | 含义 | HTTP | category | status |
| --- | --- | --- | --- | --- | --- |
| 100403 | UNAUTHORIZED | 未登录、凭证无效或会话失效 | 401 | AUTH | active |
| 100404 | FORBIDDEN | 已登录但无访问权限 | 403 | AUTH | active |
| 400001 | PARAM_REQUIRED | 必填参数缺失或为空 | 400 | VALIDATION | active |
| 400002 | PARAM_INVALID | 参数值或类型无效 | 400 | VALIDATION | active |
| 400003 | PARAM_OUT_OF_RANGE | 参数超出允许范围 | 400 | VALIDATION | active |
| 400004 | PARAM_FORMAT_INVALID | 参数格式无效 | 400 | VALIDATION | active |
| 400005 | PARAM_LENGTH_INVALID | 参数长度不符合要求 | 400 | VALIDATION | active |
| 400006 | INVALID_JSON | JSON 解析失败 | 400 | VALIDATION | active |
| 400007 | NOT_FOUND | 目标资源不存在（仅框架层） | 404 | RESOURCE | active |
| 400008 | INTERNAL_ERROR | 未预期的内部错误 | 500 | INTERNAL | active |
