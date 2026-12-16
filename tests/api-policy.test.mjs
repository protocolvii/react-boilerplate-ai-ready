import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parsePolicy, policyErrors } from '../scripts/api-policy.mjs';

const managed = { defaultMode: 'managed', domains: {} };
const external = { defaultMode: 'external', domains: {} };
const operations = tags => new Map([['listDevices', { operation: { tags } }]]);
const devices = operations(['设备管理', '设备分类']);
const route = { operationId: 'listDevices' };
const prototypeRoute = { ...route, prototype: true };

test('拒绝非法 JSON、缺失字段、错误类型和空白域名', () => {
  assert.throws(() => parsePolicy('{'), SyntaxError);
  for (const value of [null, {}, { defaultMode: 'managed' }, ...[null, [], 'managed', { ' ': 'managed' }, { '': 'managed' }].map(domains => ({ ...managed, domains }))]) {
    assert.throws(() => parsePolicy(JSON.stringify(value)), /defaultMode|domains/);
  }
});

test('拒绝非法默认模式和域模式', () => {
  assert.throws(() => parsePolicy('{"defaultMode":"other","domains":{}}'), /defaultMode/);
  assert.throws(() => parsePolicy('{"defaultMode":"managed","domains":{"设备管理":false}}'), /设备管理/);
});

test('仅第一个 tag 决定业务域，域配置优先于默认模式', () => {
  const policy = parsePolicy('{"defaultMode":"external","domains":{"设备管理":"managed"}}');
  assert.deepEqual(policyErrors(policy, devices, [route]), []);
  assert.match(policyErrors({ ...managed, domains: { 设备管理: 'external' } }, devices, [])[0], /external 域不应维护契约/);
});

test('external 域同时报告契约和对应 Mock 路由', () => {
  const errors = policyErrors(external, devices, [route]);
  assert.equal(errors.length, 2);
  assert.match(errors[0], /设备管理.*listDevices.*external 域不应维护契约/);
  assert.match(errors[1], /设备管理.*listDevices.*external 域不应维护 Mock/);
});

test('首个 tag 缺失或无效时无法判定业务域', () => {
  for (const tags of [undefined, [], '设备管理', [' ', '设备管理'], [1]]) {
    assert.match(policyErrors(managed, operations(tags), [])[0], /listDevices.*无法判定业务域/);
  }
});

test('空契约允许没有路由或只有原型 Mock', () => {
  assert.deepEqual(policyErrors(external, new Map(), []), []);
  assert.deepEqual(policyErrors(managed, new Map(), [prototypeRoute]), []);
});

test('原型 Mock 不得与契约操作重名', () => {
  assert.match(policyErrors(managed, devices, [prototypeRoute])[0], /listDevices.*原型 Mock/);
});

test('无契约的普通路由不能用非布尔值绕过检查', () => {
  for (const prototype of [undefined, false, 'true']) {
    assert.match(policyErrors(external, new Map(), [{ ...route, prototype }])[0], /缺少契约/);
  }
});
