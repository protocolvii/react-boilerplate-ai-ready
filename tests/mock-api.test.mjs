import assert from 'node:assert/strict';

import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { createMockMiddleware, mockApi } from '../vite/mock-api.mjs';
import configure from '../vite.config.mjs';

test('mock API supports login, refresh, password changes and logout through HTTP', async t => {
  const state = { sessions: new Map(), password: 'admin123' };
  const middleware = createMockMiddleware(state);
  const server = createServer((req, res) =>
    middleware(req, res, () => {
      res.writeHead(418);
      res.end('not a mock route');
    })
  );
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const request = async (path, method = 'GET', body, token) => {
    const res = await fetch(`${origin}${path}`, {
      method,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: res.status, body: res.status === 204 ? await res.text() : await res.json() };
  };
  const login = password => request('/api/authorizations', 'POST', { username: 'admin', password });

  assert.equal((await fetch(`${origin}/login`)).status, 418);
  assert.equal((await fetch(`${origin}/apiary`)).status, 418);
  assert.equal((await request('/api/unconfigured')).status, 404);
  assert.equal((await request('/api/user')).status, 401);
  assert.equal((await login('wrong-password')).status, 400);
  const malformed = await fetch(`${origin}/api/authorizations`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad json' });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).errmsg, '请求体不是有效 JSON');

  assert.equal((await login('wrong')).body.errcode, 100400);
  for (const [password, code] of [
    ['', 400001],
    [false, 400002],
    ['x'.repeat(1025), 400005],
    ['  ', 100400]
  ]) {
    assert.equal((await login(password)).body.errcode, code);
  }
  assert.equal((await request('/api/authorizations', 'POST', { username: 'admin', password: 'admin123', extra: true })).body.errcode, 400009);
  const unsupported = await fetch(origin + '/api/authorizations', { method: 'POST', body: '{}' });
  assert.equal(unsupported.status, 415);
  assert.equal((await unsupported.json()).errcode, 400012);
  const large = await login('x'.repeat(1048576));
  assert.equal(large.status, 413);
  assert.equal(large.body.errcode, 400011);
  state.disabled = true;
  assert.deepEqual(await login('admin123'), { status: 403, body: { errcode: 100401, errmsg: '账号已禁用' } });
  state.disabled = false;
  const loggedIn = await login('admin123');
  assert.equal(loggedIn.status, 200);
  assert.equal('errcode' in loggedIn.body, false);
  assert.equal(loggedIn.body.expires_in, 7200);
  const auth = loggedIn.body;
  const user = await request('/api/user', 'GET', undefined, auth.access_token);
  assert.equal(user.body.username, 'admin');
  assert.equal((await request(`/api/authorizations/${auth.id}`, 'PUT', undefined, 'wrong-refresh')).status, 401);

  const refreshed = await request(`/api/authorizations/${auth.id}`, 'PUT', undefined, auth.refresh_token);
  assert.equal(refreshed.status, 200);
  const current = refreshed.body;
  assert.notEqual(current.access_token, auth.access_token);
  assert.equal((await request('/api/user', 'GET', undefined, auth.access_token)).status, 401);
  assert.equal((await request('/api/user', 'GET', undefined, current.access_token)).status, 200);

  assert.equal(current.id, auth.id);
  assert.notEqual(current.refresh_token, auth.refresh_token);
  assert.equal(current.access_token.split('.').length, 3);
  const endpoint = '/api/authorizations/' + auth.id;
  assert.equal((await request(endpoint, 'PUT', undefined, auth.refresh_token)).status, 401);
  const other = (await login('admin123')).body;
  assert.equal((await request(endpoint, 'DELETE', undefined, other.access_token)).status, 401);
  assert.equal((await request(endpoint, 'PUT', undefined, other.refresh_token)).status, 401);
  state.forbidden = true;
  assert.equal((await request(endpoint, 'DELETE', undefined, current.access_token)).body.errcode, 100404);
  state.forbidden = false;
  const revoke = () => request('/api/authorizations/' + other.id, 'DELETE', undefined, other.access_token);
  state.revokeFailed = true;
  assert.equal((await revoke()).status, 503);
  state.revokeFailed = false;
  assert.deepEqual(await revoke(), { status: 204, body: '' });
  assert.equal((await request('/api/user', 'GET', undefined, other.access_token)).status, 401);
  const change = (old, password, confirm = password) =>
    request(
      '/api/user/password',
      'PUT',
      {
        old_password: old,
        new_password: password,
        confirm_password: confirm
      },
      current.access_token
    );
  assert.equal((await change('wrong-old', 'newpass123')).status, 400);
  assert.equal((await change('admin123', 'newpass123', 'different')).status, 400);
  state.revokeFailed = true;
  assert.deepEqual(await change('admin123', 'newpass123'), { status: 503, body: { errcode: 400013, errmsg: '服务暂不可用' } });
  state.revokeFailed = false;
  const second = (await login('admin123')).body;
  assert.deepEqual(await change('admin123', 'newpass123'), { status: 204, body: '' });
  assert.equal((await request('/api/user', 'GET', undefined, second.access_token)).status, 401);
  assert.equal((await login('admin123')).status, 400);
  assert.equal((await login('newpass123')).status, 200);
  assert.equal((await request(`/api/authorizations/${current.id}`, 'DELETE')).status, 401);
  assert.equal((await request('/api/user', 'GET', undefined, current.access_token)).status, 401);
});

test('mock mode is opt-in, isolated from the normal proxy and forbidden in builds and preview', () => {
  const previousStage = process.env.STAGE;
  delete process.env.STAGE;
  try {
    const mock = configure({ command: 'serve', mode: 'mock' });
    const normal = configure({ command: 'serve', mode: 'development' });
    const build = configure({ command: 'build', mode: 'production' });
    assert(mock.plugins.some(plugin => plugin.name === 'app-mock-api'));
    assert(!normal.plugins.some(plugin => plugin.name === 'app-mock-api'));
    assert(!build.plugins.some(plugin => plugin.name === 'app-mock-api'));
    assert.equal(mock.server.proxy, undefined);
    assert(normal.server.proxy);
    assert.equal(mock.server.port, normal.server.port + 1);
    assert.equal(mock.define['process.env.STAGE'], '"dev"');
    assert.throws(() => configure({ command: 'build', mode: 'mock' }), /仅用于/);
    assert.throws(() => configure({ command: 'serve', mode: 'mock', isPreview: true }), /仅用于/);
  } finally {
    if (previousStage === undefined) delete process.env.STAGE;
    else process.env.STAGE = previousStage;
  }
});

test('mock plugin retains sessions and password across Vite reconfiguration, isolated by project', async t => {
  const root = `mock-reload-${Date.now()}`;
  let middleware;
  const configurePlugin = project =>
    mockApi().configureServer({
      config: { root: project, logger: { info() {} } },
      middlewares: {
        use(value) {
          middleware = value;
        }
      }
    });
  configurePlugin(root);
  const server = createServer((req, res) =>
    middleware(req, res, () => {
      res.writeHead(404);
      res.end();
    })
  );
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  t.after(() => {
    globalThis[Symbol.for('react-boilerplate:mock-api')].delete(root);
    globalThis[Symbol.for('react-boilerplate:mock-api')].delete(`${root}-other`);
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const logged = await fetch(`${base}/api/authorizations`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: 'admin123' }) });
  const auth = await logged.json();
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.access_token}` };
  const changed = await fetch(`${base}/api/user/password`, { method: 'PUT', headers, body: JSON.stringify({ old_password: 'admin123', new_password: 'newpass123', confirm_password: 'newpass123' }) });
  assert.equal(changed.status, 204);
  configurePlugin(root);
  assert.equal((await fetch(`${base}/api/user`, { headers })).status, 401);
  const relogin = await fetch(`${base}/api/authorizations`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: 'newpass123' }) });
  assert.equal(relogin.status, 200);
  headers.Authorization = 'Bearer ' + (await relogin.json()).access_token;
  configurePlugin(root);
  assert.equal((await fetch(`${base}/api/user`, { headers })).status, 200);
  configurePlugin(`${root}-other`);
  assert.equal((await fetch(`${base}/api/user`, { headers })).status, 401);
});
