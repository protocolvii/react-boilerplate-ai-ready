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

test('equipment writes, filtering, pagination and conflicts match the contract', async t => {
  const middleware = createMockMiddleware();
  const server = createServer((req, res) => middleware(req, res, () => res.writeHead(404).end()));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}${contract.servers[0].url}`;
  let token;
  async function call(operationId, { id, body, query = '' } = {}) {
    const { method, path } = operations.get(operationId);
    const res = await fetch(base + path.replace('{id}', id) + query, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body)
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : undefined;
    assertApiResponse(operationId, res.status, data);
    return { status: res.status, data };
  }

  const list = query => call('listEquipment', { query });
  assert.equal((await list()).status, 401);
  const password = createHash('md5').update('admin123').digest('hex');
  token = (await call('createAuthorization', { body: { username: 'admin', password } })).data.access_token;
  assert.equal((await list('?page=0')).status, 400);
  assert.equal((await list('?per_page=101')).data.errcode, 400003);
  const initial = (await list()).data;
  const locked = initial.items.find(item => item.is_testing);
  const body = { code: 'A001', name: '一号设备', status: 0 };
  assert.equal((await call('updateEquipment', { id: locked.id, body })).data.errcode, 100003);
  assert.equal((await call('deleteEquipment', { id: locked.id })).data.errcode, 100003);
  for (const [input, expected] of [
    [{ name: body.name, status: 0 }, 400001],
    [{ code: body.code, status: 0 }, 400001],
    [{ ...body, status: '1' }, 400002],
    [{ ...body, status: 2 }, 400002],
    [{ ...body, id: 1 }, 400004],
    [{ ...body, uuid: locked.uuid }, 400004],
    [{ ...body, is_testing: 0 }, 400004],
    [{ ...body, code: '   ' }, 400001],
    [{ ...body, code: 'a'.repeat(65) }, 400004],
    [{ ...body, name: '名'.repeat(101) }, 400004]
  ]) {
    const result = await call('createEquipment', { body: input });
    assert.equal(result.status, 400, JSON.stringify(input));
    assert.equal(result.data.errcode, expected, JSON.stringify(input));
  }
  assert.equal((await call('updateEquipment', { id: locked.id, body: { ...body, code: initial.items[0].code } })).data.errcode, 100003);
  const create = () => call('createEquipment', { body });
  const results = await Promise.all([create(), create()]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  assert.equal(results.find(r => r.status === 409).data.errcode, 100002);
  const identity = results.find(r => r.status === 200).data;
  const { id } = identity;
  assert.deepEqual((await list('?keyword=a00&status=0')).data.items, [{ ...identity, ...body, is_testing: 0, last_test_time: null }]);
  const second = (await list('?page=2&per_page=1')).data;
  assert.equal(second.page_count, initial.record_count + 1);
  assert.deepEqual(second.items, [initial.items[0]]);
  const update = changes => call('updateEquipment', { id, body: { ...body, ...changes } });
  assert.equal((await update({ status: 2 })).data.errcode, 400003);
  assert.equal((await update({ code: locked.code })).data.errcode, 100002);
  assert.equal((await update({ name: '二号设备', status: 1 })).status, 204);
  assert.equal((await list('?keyword=二号&status=1')).data.items[0].id, id);
  assert.equal((await list('?keyword=a001&status=0')).data.record_count, 0);
  assert.equal((await call('deleteEquipment', { id })).status, 204);
  assert.equal((await list('?keyword=a001')).data.record_count, 0);
  const missing = await call('deleteEquipment', { id });
  assert.equal(missing.status, 404);
  assert.equal(missing.data.errcode, 100001);
  assert.equal((await update({})).data.errcode, 100001);
  assert.equal((await update({ status: 2 })).data.errcode, 400003);
});
