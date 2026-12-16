import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { changeErrors, parsePolicy, policyErrors } from '../scripts/api-policy.mjs';

const managed = { defaultMode: 'managed', domains: {} };
const external = { defaultMode: 'external', domains: {} };
const operations = tags => new Map([['listDevices', { operation: { tags } }]]);
const devices = operations(['设备管理', '设备分类']);
const route = { operationId: 'listDevices' };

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

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'api-policy-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd });
  const write = (file, data) => writeFileSync(join(cwd, file), data);
  git('init', '-q', '-b', 'main');
  for (const dir of ['contracts/modules', 'vite/mock']) mkdirSync(join(cwd, dir), { recursive: true });
  write('contracts/openapi.yaml', 'paths: {/devices: {get: {operationId: listDevices, tags: [设备管理, 设备分类]}}}');
  write('vite/mock/device.mjs', "export const routes = [{operationId: 'listDevices'}]");
  git('add', '.');
  git('commit', '-qm', 'fixture');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  return { git, write, check: policy => changeErrors(policy, devices, cwd) };
}

test('external 保留存量契约和 Mock，仍校验首个 tag 和路由关联', t => {
  const { check } = fixture(t);
  assert.deepEqual(check(external), []);
  assert.deepEqual(policyErrors(devices, [route]), []);
  for (const tags of [undefined, [], '设备管理', [' ', '设备管理'], [1]]) {
    assert.match(policyErrors(operations(tags), [])[0], /listDevices.*无法判定业务域/);
  }
  assert.match(policyErrors(devices, [{ operationId: 'unknown' }])[0], /缺少契约/);
});

test('external 拦截分支提交、暂存、工作区修改和未跟踪文件，managed 允许', t => {
  const { git, write, check } = fixture(t);
  write('contracts/modules/x.md', 'draft');
  git('add', '.');
  git('commit', '-qm', 'feature');
  write('vite/mock/staged.mjs', '');
  git('add', '.');
  write('vite/mock/device.mjs', "export const routes = [{operationId: 'listDevices'}];");
  write('contracts/modules/含 空格.md', '');
  const errors = check(external);
  assert.equal(errors.length, 4);
  for (const file of ['x.md', 'staged.mjs', 'device.mjs', '含 空格.md']) assert(errors.some(error => error.includes(file) && error.includes('external')));
  assert.deepEqual(check(managed), []);
});

test('操作与 Mock 取首个 tag，规格取域名，域配置覆盖默认模式', t => {
  const { write, check } = fixture(t);
  write('contracts/openapi.yaml', 'paths: {/devices: {get: {operationId: listDevices, tags: [设备管理, 设备分类], summary: list}}}');
  write('contracts/modules/设备管理.md', 'draft');
  write('vite/mock/device.mjs', "export const routes = [{operationId: 'listDevices'}];");
  assert.deepEqual(check({ ...external, domains: { 设备管理: 'managed' } }), []);
  assert.equal(check({ ...managed, domains: { 设备管理: 'external' } }).length, 3);
});
