import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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

async function startMock(t) {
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

  return request;
}

test('通过实际请求校验鉴权和用户接口的成功与错误响应', async t => {
  const request = await startMock(t);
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

function readCodes(file) {
  return load(readFileSync(new URL(`../../contracts/${file}`, import.meta.url), 'utf8')).errors;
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

test('按操作、状态汇总未登记的 const 和 enum，仅豁免显式历史操作', () => {
  const responses = { 200: errorResponse({ const: 0 }), 400: errorResponse({ enum: [400001, 100999] }), 409: errorResponse({ const: 100998 }) };
  const entries = [
    ['example', { operation: { responses } }],
    ['legacy', { operation: { responses, 'x-legacy': true } }]
  ];
  const errors = registrationErrors(entries, new Map([[400001, 400]]), { resolveRef, resolveResponse });
  assert.equal(errors.length, 2);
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
  assert.throws(() => assertApiResponse('createAuthorization', 400, { errcode: 100002, errmsg: '失败' }), /createAuthorization 400\nbody.errcode 实际 100002 不被允许，期望 \[400\]/);
});

test('分类名称模式按去首尾空白后的 Unicode 码点限制长度', () => {
  const pattern = new RegExp(contract.components.schemas.CategoryName.pattern, 'u');
  assert.match('  ' + '😀'.repeat(200) + '  ', pattern);
  assert.doesNotMatch('  ' + '😀'.repeat(201) + '  ', pattern);
  assert.doesNotMatch('   ', pattern);
});

test('设备引用冲突仅适用于删除分类', () => {
  const error = { errcode: 100006, errmsg: '分类已被设备引用，不能删除' };
  assertApiResponse('deleteEquipmentCategory', 409, error);
  for (const operation of ['createEquipmentCategory', 'updateEquipmentCategory']) {
    assert.throws(() => assertApiResponse(operation, 409, error), /100006 不被允许/);
  }
});

test('分类目录校验、移动、同级唯一和软删除', async t => {
  const request = await startMock(t);
  const { access_token: token } = await request('createAuthorization', 200, { body: { username: 'admin', password: createHash('md5').update('admin123').digest('hex') } });
  const list = () => request('listEquipmentCategories', 200, { token });
  const create = (name, parent_id, status = 200) => request('createEquipmentCategory', status, { token, body: { name, parent_id } });
  const update = (id, name, parent_id, status = 204) => request('updateEquipmentCategory', status, { token, id, body: { name, parent_id } });
  const remove = (id, status = 204) => request('deleteEquipmentCategory', status, { token, id });
  for (const op of ['listEquipmentCategories', 'createEquipmentCategory', 'updateEquipmentCategory', 'deleteEquipmentCategory']) await request(op, 401, { id: 1 });
  for (const parent of [undefined, null, '', '0', -1, 1.5]) await create('A', parent, 400);
  await create('  ', 0, 400);
  for (const length of [199, 200]) {
    const name = '😀'.repeat(length);
    const { id } = await create('  ' + name + '  ', 0);
    assert.equal((await list()).find(row => row.id === id).name, name);
    await update(id, '　' + name + '　', 0);
    await remove(id);
  }
  const tooLong = '  ' + '😀'.repeat(201) + '  ';
  const before = await list();
  assert.equal((await create(tooLong, 0, 400)).errcode, 400005);
  assert.equal((await update(before[0].id, tooLong, 0, 400)).errcode, 400005);
  assert.deepEqual(await list(), before);
  await remove('abc', 400);
  await update(0, 'A', 0, 400);
  const { id: a } = await create(' A ', 0);
  const { id: b } = await create('B', 0);
  const { id: c } = await create('A', a);
  const { id: d } = await create('D', c);
  assert.equal((await create(' a ', 0, 409)).errcode, 100003);
  await update(a, 'A', 0);
  assert.equal((await update(a, 'A', a, 409)).errcode, 100004);
  assert.equal((await update(a, 'A', d, 409)).errcode, 100004);
  assert.equal((await remove(a, 409)).errcode, 100005);
  assert.equal((await update(c, 'b', 0, 409)).errcode, 100003);
  await update(c, 'A', b);
  const rows = await list();
  assert.deepEqual(
    rows,
    [...rows].sort((x, y) => x.name.localeCompare(y.name, 'zh-CN') || x.id - y.id)
  );
  assert.equal(rows.find(x => x.id === a).name, 'A');
  assert.equal(rows.find(x => x.id === c).parent_id, b);
  assert.equal(rows.find(x => x.id === d).parent_id, c);
  await remove(a);
  assert.equal((await remove(a, 404)).errcode, 100001);
  await update(a, 'A', 0, 404);
  assert.equal((await create('E', a, 404)).errcode, 100002);
  await update(c, 'C', a, 404);
  assert.ok(!(await list()).some(x => x.id === a));
  await update(c, 'A', 0);
  await remove(d);
  await remove(c);
  await create('a', 0);
  for (const row of (await list()).sort((x, y) => y.id - x.id)) await remove(row.id);
  assert.deepEqual(await list(), []);
});
