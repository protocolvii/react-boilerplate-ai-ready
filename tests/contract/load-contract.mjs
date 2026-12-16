import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';

const source = readFileSync(new URL('../../contracts/openapi.yaml', import.meta.url), 'utf8');
// 禁止重复键覆盖已有定义。
export const contract = load(source, { json: false });
export const operations = new Map();

for (const [path, item] of Object.entries(contract.paths ?? {})) {
  for (const [key, operation] of Object.entries(item)) {
    if (!['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'].includes(key)) continue;
    const method = key.toUpperCase();
    const { operationId } = operation;
    assert(typeof operationId === 'string' && operationId.trim(), `${method} ${path} 缺少 operationId`);
    assert(!operations.has(operationId), `重复的 operationId：${operationId}`);
    operations.set(operationId, { method, path, operation });
  }
}

export function resolveRef(ref) {
  let target = contract;
  for (const part of decodeURIComponent(ref.slice(2)).split('/')) {
    const key = part.replaceAll('~1', '/').replaceAll('~0', '~');
    assert(target != null && Object.hasOwn(target, key), `引用不存在：${ref}`);
    target = target[key];
  }
  return target;
}

export function resolveResponse(response) {
  const seen = new Set();
  while (response?.$ref?.startsWith('#/')) {
    assert(!seen.has(response), `循环响应引用：${response.$ref}`);
    seen.add(response);
    response = resolveRef(response.$ref);
  }
  return response;
}
