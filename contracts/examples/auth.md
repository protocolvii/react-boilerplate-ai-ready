# 本地会话示例

启动 `npm run dev:mock` 后向 `/api/authorizations` 发送 POST，JSON 请求体如下。

```json
{ "username": "admin", "password": "admin123" }
```

1. 用响应的 access_token 请求 GET /api/user，格式为 `Authorization: Bearer <access_token>`。
2. 用 refresh_token 请求 PUT /api/authorizations/{auth_uuid}，路径填登录返回的 id，不发送请求体。两枚令牌均替换为响应值。重放旧令牌应得到 401。
3. 使用新 access_token 请求 DELETE /api/authorizations/{auth_uuid}，期望 204 空体。
4. 重新登录后，用访问令牌请求 PUT /api/user/password。例如以下 JSON 应得到 400 和错误码 100301。将确认密码改为与新密码一致后应得到 204，所有会话失效。

```json
{ "old_password": "admin123", "new_password": " New ", "confirm_password": "New" }
```
