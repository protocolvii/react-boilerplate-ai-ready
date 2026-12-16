import { randomUUID } from 'node:crypto';
import { fail, ok, readJson, token } from './helpers.mjs';

const expiresIn = 7200;

const createSession = sessions => {
  const now = Date.now();
  for (const [id, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(id);
  }
  const session = { id: randomUUID(), accessToken: randomUUID(), refreshToken: randomUUID(), expiresAt: now + expiresIn * 1000 };
  sessions.set(session.id, session);
  return session;
};
const authData = session => ({
  id: session.id,
  access_token: session.accessToken,
  refresh_token: session.refreshToken,
  expires_in: expiresIn,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString()
});

async function createAuthorization({ req, state }) {
  const body = await readJson(req);
  if (body.username !== 'admin' || body.password !== state.password) return fail(400, '用户名或密码错误');
  return ok(authData(createSession(state.sessions)));
}

function refreshAuthorization({ req, params, state: { sessions } }) {
  const session = sessions.get(params.id);
  if (!session || session.refreshToken !== token(req) || session.expiresAt <= Date.now()) return fail(401, '登录已过期，请重新登录', 100403);
  sessions.delete(session.id);
  return ok(authData(createSession(sessions)));
}

function deleteAuthorization({ params, state }) {
  state.sessions.delete(params.id);
  return ok();
}

export function isAuthenticated(req, sessions) {
  return [...sessions.values()].some(item => item.accessToken === token(req) && item.expiresAt > Date.now());
}

function getCurrentUser({ req, state }) {
  if (!isAuthenticated(req, state.sessions)) return fail(401, '请先登录', 100403);
  return ok({ id: 1, uuid: 'mock-user-admin', username: 'admin', user_type: 'admin', last_login_time: new Date().toISOString(), last_login_ip: '127.0.0.1' });
}

async function changePassword({ req, state }) {
  if (!isAuthenticated(req, state.sessions)) return fail(401, '请先登录', 100403);
  const body = await readJson(req);
  if (body.old_password !== state.password) return fail(400, '原密码错误');
  if (typeof body.new_password !== 'string' || !/^[a-f0-9]{32}$/.test(body.new_password) || body.new_password !== body.confirm_password) return fail(400, '新密码与确认密码不一致');
  state.password = body.new_password;
  return ok();
}

export const authRoutes = [
  { operationId: 'createAuthorization', method: 'POST', path: '/authorizations', handler: createAuthorization },
  { operationId: 'refreshAuthorization', method: 'PUT', path: '/authorizations/{id}', handler: refreshAuthorization },
  { operationId: 'deleteAuthorization', method: 'DELETE', path: '/authorizations/{id}', handler: deleteAuthorization },
  { operationId: 'getCurrentUser', method: 'GET', path: '/user', handler: getCurrentUser },
  { operationId: 'changePassword', method: 'PUT', path: '/user/password', handler: changePassword }
];
