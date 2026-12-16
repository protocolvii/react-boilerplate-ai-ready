import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { load } from 'js-yaml';

const modes = ['managed', 'external'];
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function parsePolicy(source) {
  const policy = JSON.parse(source);
  if (!isObject(policy) || !modes.includes(policy.defaultMode)) {
    throw new Error('defaultMode 必须是 managed 或 external');
  }
  if (!isObject(policy.domains)) throw new Error('domains 必须是对象');
  for (const [domain, mode] of Object.entries(policy.domains)) {
    if (!domain.trim()) throw new Error('domains 的域名不能为空');
    if (!modes.includes(mode)) throw new Error(`domains.${domain} 必须是 managed 或 external`);
  }
  return policy;
}

function modeFor({ defaultMode, domains }, domain) {
  return Object.hasOwn(domains, domain) ? domains[domain] : defaultMode;
}

export function policyErrors(operations, routes) {
  const errors = [];
  for (const [id, { operation }] of operations) {
    const domain = Array.isArray(operation.tags) && operation.tags[0];
    if (typeof domain !== 'string' || !domain.trim()) errors.push(`${id} 缺少有效的第一个 tag，无法判定业务域`);
  }
  for (const { operationId } of routes) {
    if (!operations.has(operationId)) errors.push(`${operationId} 缺少契约，无法判定业务域`);
  }
  return errors;
}

// 共享 OpenAPI 文件只按实际变化的操作判域，避免未动的历史操作阻塞其他域。
function changedDomains(before, after) {
  const domains = new Set();
  for (const [path, item] of Object.entries(after.paths)) {
    for (const [method, op] of Object.entries(item)) {
      const old = before.paths?.[path]?.[method];
      if (!op?.operationId || isDeepStrictEqual(old, op)) continue;
      if (old?.tags) domains.add(old.tags[0]);
      domains.add(op.tags[0]);
    }
  }
  return domains;
}

export function changeErrors(policy, operations, cwd) {
  const uniform = Object.values(policy.domains).every(mode => mode === policy.defaultMode);
  if (uniform && policy.defaultMode === 'managed') return [];
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
  const base = git('merge-base', 'origin/main', 'HEAD').trim();
  const paths = ['--', 'contracts/', 'vite/mock/'];
  const tracked = git('diff', '--no-renames', '--diff-filter=AMT', '--name-only', '-z', base, ...paths);
  const added = git('ls-files', '--others', '--exclude-standard', '-z', ...paths);
  const errors = [];
  for (const file of new Set((tracked + added).split('\0'))) {
    if (!file || file === 'contracts/README.md') continue;
    if (uniform) {
      errors.push(`${file}：external 模式不允许新增或修改`);
      continue;
    }
    const domains = new Set();
    if (file === 'contracts/openapi.yaml') {
      const before = load(git('show', base + ':' + file));
      const after = load(readFileSync(join(cwd, file), 'utf8'));
      for (const domain of changedDomains(before, after)) domains.add(domain);
    } else if (file.startsWith('vite/mock/') && file.endsWith('.mjs')) {
      const source = readFileSync(join(cwd, file), 'utf8');
      for (const [, id] of source.matchAll(/\boperationId\s*:\s*['"]([^'"]+)['"]/g)) {
        const entry = operations.get(id);
        if (entry) domains.add(entry.operation.tags[0]);
      }
    }
    if (!domains.size) domains.add(basename(file, extname(file)));
    for (const domain of domains) {
      if (modeFor(policy, domain) === 'external') errors.push(`${file}：external 模式不允许新增或修改（${domain}）`);
    }
  }
  return errors;
}
