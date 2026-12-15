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

function readCodes(file) {
  return load(readFileSync(new URL(`../../contracts/${file}`, import.meta.url), 'utf8')).errors.map(entry => entry.errcode);
}

function declaredCodes(schema) {
  const codes = new Set();
  const visited = [new Set(), new Set()];
  function visit(node, isCode = false) {
    const seen = visited[Number(isCode)];
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (node.$ref?.startsWith('#/')) visit(resolveRef(node.$ref), isCode);
    if (isCode) {
      if (Object.hasOwn(node, 'const')) codes.add(node.const);
      for (const code of node.enum ?? []) codes.add(code);
    } else {
      visit(node.properties?.errcode, true);
    }
    for (const key of ['allOf', 'anyOf', 'oneOf']) {
      for (const branch of node[key] ?? []) visit(branch, isCode);
    }
    for (const key of ['if', 'then', 'else']) visit(node[key], isCode);
  }
  visit(schema);
  return codes;
}

function registrationErrors(entries, registered) {
  const errors = [];
  for (const [id, { operation }] of entries) {
    if (operation['x-legacy'] === true) continue;
    for (const [status, response] of Object.entries(operation.responses)) {
      if (!/^(?:[45](?:\d\d|XX)|default)$/.test(status)) continue;
      for (const media of Object.values(resolveResponse(response).content ?? {})) {
        for (const code of declaredCodes(media.schema)) {
          if (!registered.has(code)) errors.push(`contracts/openapi.yaml ${id} ${status} body.errcode 实际 ${JSON.stringify(code)} 未登记，期望系统快照或项目登记表中的码`);
        }
      }
    }
  }
  return errors;
}

test('项目级码不得重复或占用系统保留位置，非历史操作的错误码必须已登记', () => {
  const registered = new Set(readCodes('system-error-codes.yaml'));
  const errors = [];
  for (const code of readCodes('error-codes.yaml')) {
    if (!Number.isInteger(code) || registered.has(code) || (code >= 400000 && code <= 400999) || code === 100403 || code === 100404) {
      errors.push(`contracts/error-codes.yaml errcode 实际 ${JSON.stringify(code)}，期望未占用且非系统保留的整数`);
    }
    registered.add(code);
  }
  errors.push(...registrationErrors(operations, registered));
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
  const errors = registrationErrors(entries, new Set([400001]));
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

test('equipment writes, filtering, pagination and conflicts match the contract', async t => {
  const middleware = createMockMiddleware();
  const server = createServer((req, res) => middleware(req, res, () => res.writeHead(404).end()));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}${contract.servers[0].url}`;
  let token;
  async function call(operationId, { id, body, rawBody, query = '' } = {}) {
    const { method, path } = operations.get(operationId);
    const res = await fetch(base + path.replace('{id}', id) + query, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: rawBody ?? JSON.stringify(body)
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
  assert.equal((await list('?status=2')).data.errcode, 400002);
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
    [{ ...body, code: 'a'.repeat(65) }, 400005],
    [{ ...body, name: '名'.repeat(101) }, 400005]
  ]) {
    const result = await call('createEquipment', { body: input });
    assert.equal(result.status, 400, JSON.stringify(input));
    assert.equal(result.data.errcode, expected, JSON.stringify(input));
  }
  assert.equal((await call('updateEquipment', { id: locked.id, body: { ...body, code: initial.items[0].code } })).data.errcode, 100003);
  for (const operation of ['createEquipment', 'updateEquipment']) {
    for (const [rawBody, expected] of [
      ['', 400001],
      ['{', 400006],
      ['[]', 400002],
      ['null', 400002],
      ['"text"', 400002],
      [' '.repeat(65535) + '{}', 400004]
    ]) {
      const result = await call(operation, { id: locked.id, rawBody });
      assert.equal(result.status, 400);
      assert.equal(result.data.errcode, expected);
    }
  }
  assert.equal((await call('updateEquipment', { id: 'abc', body })).data.errcode, 400004);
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
  assert.equal((await update({ status: 2 })).data.errcode, 400002);
  assert.equal((await update({ code: locked.code })).data.errcode, 100002);
  assert.equal((await update({ name: '二号设备', status: 1 })).status, 204);
  assert.equal((await list('?keyword=二号&status=1')).data.items[0].id, id);
  assert.equal((await list('?keyword=a001&status=0')).data.record_count, 0);
  assert.equal((await call('deleteEquipment', { id })).status, 204);
  assert.equal((await list('?keyword=a001')).data.record_count, 0);
  assert.equal((await list()).data.record_count, initial.record_count);
  const duplicate = await create();
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.data.errcode, 100002);
  const missing = await call('deleteEquipment', { id });
  assert.equal(missing.status, 404);
  assert.equal(missing.data.errcode, 100001);
  const deletedUpdate = await update({});
  assert.equal(deletedUpdate.status, 404);
  assert.equal(deletedUpdate.data.errcode, 100001);
  assert.equal((await update({ status: 2 })).data.errcode, 400002);

  const code = '😀'.repeat(64);
  const name = '名'.repeat(100);
  const boundary = await call('createEquipment', { body: { code: ' ' + code + ' ', name: ' ' + name + ' ', status: 1 } });
  assert.equal(boundary.status, 200);
  const saved = (await list()).data.items[0];
  assert.equal(saved.code, code);
  assert.equal(saved.name, name);
  assert.equal((await call('updateEquipment', { id: saved.id, body: { code: code + '😀', name, status: 1 } })).data.errcode, 400005);
});
