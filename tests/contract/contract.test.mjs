import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { createMockMiddleware } from '../../vite/mock-api.mjs';
import { routes } from '../../vite/mock/routes.mjs';
import { assertApiResponse } from './assert-api-response.mjs';
import { contract, operations } from './load-contract.mjs';

function checkRefs(node) {
  if (!node || typeof node !== 'object') return;
  if (node.$ref?.startsWith('#/')) {
    let target = contract;
    for (const part of decodeURIComponent(node.$ref.slice(2)).split('/')) {
      const key = part.replaceAll('~1', '/').replaceAll('~0', '~');
      assert(target != null && Object.hasOwn(target, key), `引用不存在：${node.$ref}`);
      target = target[key];
    }
  }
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
  const middleware = createMockMiddleware();
  const server = createServer((req, res) => middleware(req, res, () => res.writeHead(404).end()));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}${contract.servers[0].url}`;
  async function request(operationId, expected, { id, token, body } = {}) {
    const { method, path } = operations.get(operationId);
    const res = await fetch(base + path.replace('{id}', id), {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body)
    });
    const data = res.status === 204 ? undefined : await res.json();
    assertApiResponse(operationId, res.status, data);
    assert.equal(res.status, expected, operationId);
    return data;
  }

  const hash = value => createHash('md5').update(value).digest('hex');
  const password = hash('admin123');
  const next = hash('newpass123');
  await request('createAuthorization', 400, { body: { username: 'admin', password: next } });
  const auth = await request('createAuthorization', 200, { body: { username: 'admin', password } });
  await request('refreshAuthorization', 401, { id: auth.id, token: 'invalid' });
  const session = await request('refreshAuthorization', 200, { id: auth.id, token: auth.refresh_token });
  const token = session.access_token;
  await request('getCurrentUser', 200, { token });
  const body = { old_password: password, new_password: next, confirm_password: next };
  await request('changePassword', 401, { body });
  await request('changePassword', 400, { token, body: { ...body, old_password: next } });
  await request('changePassword', 200, { token, body });
  await request('deleteAuthorization', 200, { id: session.id });
  await request('getCurrentUser', 401, { token });
});
