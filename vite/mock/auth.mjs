import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { fail, ok, readJson, token } from './helpers.mjs';

const secret = randomBytes(32);
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
function issue(sid, scopes, ttl) {
  const iat = Math.floor(Date.now() / 1000);
  const data = encode({ alg: 'HS256', typ: 'JWT' }) + '.' + encode({ sid, scopes, jti: randomUUID(), iat, exp: iat + ttl });
  return data + '.' + createHmac('sha256', secret).update(data).digest('base64url');
}
function rotate(state, previous) {
  const id = previous?.id ?? randomUUID();
  const now = new Date().toISOString();
  const expires = 7200;
  const refreshTTL = 604800;
  const body = { id, access_token: issue(id, ['ROLE_MEMBER', 'ROLE_ADMIN'], expires), refresh_token: issue(id, ['ROLE_REFRESH_TOKEN'], refreshTTL), expires_in: expires, created_at: previous?.created_at ?? now, updated_at: now };
  state.sessions.set(id, { ...body, expiresAt: Date.now() + expires * 1000, refreshExpiresAt: Date.now() + refreshTTL * 1000 });
  return ok(body);
}

const unavailable = () => fail(503, '服务暂不可用', 400013);
const unauthorized = () => fail(401, '未登录或凭证无效', 100403);
const empty = () => ({ status: 204 });
function authenticated(handler, refresh = false) {
  return async context => {
    const { req, state, params } = context;
    const id = params.auth_uuid?.toLowerCase();
    if (id && !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) return fail(400, '会话标识格式不正确', 400004);
    const value = token(req);
    const session = id ? state.sessions.get(id) : [...state.sessions.values()].find(item => item.access_token === value);
    if (!session || (refresh ? session.refresh_token !== value || session.refreshExpiresAt <= Date.now() : session.access_token !== value || session.expiresAt <= Date.now())) return unauthorized();
    if (!refresh && state.forbidden) return fail(403, '无访问权限', 100404);
    if (state.unavailable) return unavailable();
    return handler(state, session, context);
  };
}

function validate(body, fields) {
  if (Object.keys(body).some(key => !fields.includes(key))) return fail(400, '包含未定义字段', 400009);
  for (const key of fields) {
    const v = body[key];
    if (v === undefined || v === '') return fail(400, key + '不能为空', 400001);
    if (typeof v !== 'string') return fail(400, key + '类型不正确', 400002);
    if ([...v].length > (key === 'username' ? 100 : 1024)) return fail(400, key + '长度不符合要求', 400005);
  }
}

async function login({ req, state }) {
  const body = await readJson(req);
  const error = validate(body, ['username', 'password']);
  if (error) return error;
  if (body.username !== 'admin' || body.password !== state.password) return fail(400, '账号或密码不正确', 100400);
  if (state.disabled) return fail(403, '账号已禁用', 100401);
  if (state.unavailable) return unavailable();
  state.lastLogin = new Date().toISOString();
  return rotate(state);
}
const refresh = authenticated((state, session) => (state.revokeFailed ? unavailable() : rotate(state, session)), true);
const logout = authenticated((state, session) => {
  if (state.revokeFailed) return unavailable();
  state.sessions.delete(session.id);
  return empty();
});
const current = authenticated(state => ok({ id: 1, uuid: '63f0f645-9072-4ae9-8816-7a741e97ad20', username: 'admin', user_type: 10, mobile: null, last_login_time: state.lastLogin ?? null, last_login_ip: '127.0.0.1' }));
async function changePassword(context) {
  const body = await readJson(context.req);
  const error = validate(body, ['old_password', 'new_password', 'confirm_password']);
  if (error) return error;
  return authenticated(state => {
    if (body.new_password !== body.confirm_password) return fail(400, '新密码和确认密码不一致', 100301);
    if (body.old_password !== state.password) return fail(400, '原密码错误', 100407);
    if (state.revokeFailed) return unavailable();
    state.password = body.new_password;
    state.sessions.clear();
    return empty();
  })(context);
}
export const authRoutes = [
  { operationId: 'login', method: 'POST', path: '/authorizations', handler: login },
  { operationId: 'refresh', method: 'PUT', path: '/authorizations/{auth_uuid}', handler: refresh },
  { operationId: 'logout', method: 'DELETE', path: '/authorizations/{auth_uuid}', handler: logout },
  { operationId: 'current', method: 'GET', path: '/user', handler: current },
  { operationId: 'changePassword', method: 'PUT', path: '/user/password', handler: changePassword }
];
