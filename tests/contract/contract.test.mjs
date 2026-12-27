import { projectCodes } from '../../scripts/project-codes.mjs';
import assert from 'node:assert/strict';

import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { load } from 'js-yaml';
import { createMockMiddleware } from '../../vite/mock-api.mjs';
import { routes } from '../../vite/mock/routes.mjs';
import { assertApiResponse } from './assert-api-response.mjs';
import { contract, operations, resolveRef, resolveResponse } from './load-contract.mjs';
import { checkRegistry, registrationErrors } from './error-codes.mjs';
import './error-codes.test.mjs';

function checkRefs(node) {
  if (!node || typeof node !== 'object') return;
  if (node.$ref?.startsWith('#/')) resolveRef(node.$ref);
  Object.values(node).forEach(checkRefs);
}

test('操作标识唯一，路径参数必填，成功响应和内部引用完整', () => {
  // 建立索引时已检查标识是否存在且唯一。
  assert(operations.size > 0);
  for (const [id, { path, operation }] of operations) {
    const parameters = [...(contract.paths[path].parameters ?? []), ...(operation.parameters ?? [])];
    for (const [, name] of path.matchAll(/\{([^}]+)\}/g)) {
      const parameter = parameters.findLast(p => p.in === 'path' && p.name === name);
      assert.equal(parameter?.required, true, `${id} 缺少必填路径参数 ${name}`);
    }
    assert(
      Object.keys(operation.responses).some(code => /^2(\d\d|XX)$/.test(code)),
      `${id} 缺少成功响应`
    );
  }
  checkRefs(contract);
});

test('契约与模拟路由双向覆盖，方法和路径一致', () => {
  for (const id of operations.keys())
    assert(
      routes.some(route => route.operationId === id),
      `${id} 缺少模拟路由`
    );
  for (const { operationId, method, path } of routes) {
    const entry = operations.get(operationId);
    assert(entry, `${operationId} 缺少契约`);
    assert.equal(entry.method, method, operationId);
    assert.equal(entry.path, path, operationId);
  }
});

test('通过实际请求校验鉴权和用户接口的成功与错误响应', async t => {
  const state = { sessions: new Map(), password: 'admin123' };
  const middleware = createMockMiddleware(state);
  const server = createServer((req, res) => middleware(req, res, () => res.writeHead(404).end()));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}${contract.servers[0].url}`;
  async function request(operationId, expected, { id, token, body } = {}) {
    const { method, path } = operations.get(operationId);
    const res = await fetch(base + path.replace('{auth_uuid}', id), {
      method,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body)
    });
    const data = res.status === 204 ? undefined : await res.json();
    assertApiResponse(operationId, res.status, data);
    assert.equal(res.status, expected, operationId);
    return data;
  }

  const password = 'admin123';
  const next = ' New Pass ';
  await request('login', 400, { body: { username: 'admin', password: next } });
  const auth = await request('login', 200, { body: { username: 'admin', password } });
  await request('refresh', 401, { id: auth.id, token: 'invalid' });
  const session = await request('refresh', 200, { id: auth.id, token: auth.refresh_token });
  const token = session.access_token;
  state.forbidden = true;
  await request('current', 403, { token });
  state.forbidden = false;
  state.unavailable = true;
  await request('current', 503, { token });
  state.unavailable = false;
  await request('current', 200, { token });
  const body = { old_password: password, new_password: next, confirm_password: next };
  await request('changePassword', 401, { body });
  assert.equal((await request('changePassword', 400, { token, body: { ...body, old_password: next } })).errcode, 100407);
  assert.equal((await request('changePassword', 400, { token, body: { ...body, confirm_password: password } })).errcode, 100301);
  await request('changePassword', 204, { token, body });
  await request('current', 401, { token });
  const fresh = await request('login', 200, { body: { username: 'admin', password: next } });
  await request('logout', 204, { id: fresh.id, token: fresh.access_token });
  await request('current', 401, { token: fresh.access_token });
});

function readCodes(file) {
  const data = load(readFileSync(new URL(`../../contracts/${file}`, import.meta.url), 'utf8'));
  return file === 'error-codes.yaml' ? projectCodes(data) : data.errors;
}

test('项目登记表合法，错误响应符合登记的 HTTP 状态', () => {
  const { registered, errors } = checkRegistry(readCodes('system-error-codes.yaml'), readCodes('error-codes.yaml'));
  errors.push(...registrationErrors(operations, registered, { resolveRef, resolveResponse }));
  if (errors.length) assert.fail(errors.join('\n'));
});

function errorResponse(errcode) {
  const schema = { type: 'object', required: ['errcode'], properties: { errcode } };
  return { content: { 'application/json': { schema } } };
}

test('按操作、状态汇总未登记的 const 和 enum，包括带历史标记的操作', () => {
  const responses = { 200: errorResponse({ const: 0 }), 400: errorResponse({ enum: [400001, 100999] }), 409: errorResponse({ const: 100998 }) };
  const entries = [
    ['example', { operation: { responses } }],
    ['legacy', { operation: { responses, 'x-legacy': true } }]
  ];
  const errors = registrationErrors(entries, new Map([[400001, 400]]), { resolveRef, resolveResponse });
  assert.equal(errors.length, 4);
  assert.match(errors[0], /example 400 .*100999/);
  assert.match(errors[1], /example 409 .*100998/);
});

test('响应必须符合当前状态的允许集合，历史操作也不例外', t => {
  const id = 'exampleConflict';
  const responses = { 400: errorResponse({ const: 100002 }), 409: errorResponse({ enum: [400009] }) };
  assert(!operations.has(id));
  operations.set(id, { operation: { responses } });
  t.after(() => operations.delete(id));
  assertApiResponse(id, 409, { errcode: 400009 });
  assert.throws(() => assertApiResponse(id, 409, { errcode: 100002 }), /exampleConflict 409\nbody.errcode 实际 100002 不被允许，期望 \[400009\]/);
  assert.throws(() => assertApiResponse('login', 400, { errcode: 100002, errmsg: '失败' }), /login 400\nbody.errcode 实际 100002 不被允许，期望 \[400001,.*100400\]/);
});
