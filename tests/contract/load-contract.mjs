import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';

const source = readFileSync(new URL('../../contracts/openapi.yaml', import.meta.url), 'utf8');
// 禁止重复键覆盖已有定义。
export const contract = load(source, { json: false });
export const operations = new Map();

for (const [path, item] of Object.entries(contract.paths)) {
  for (const [key, operation] of Object.entries(item)) {
    if (!['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'].includes(key)) continue;
    const method = key.toUpperCase();
    const { operationId } = operation;
    assert(typeof operationId === 'string' && operationId.trim(), `${method} ${path} 缺少 operationId`);
    assert(!operations.has(operationId), `重复的 operationId：${operationId}`);
    operations.set(operationId, { method, path, operation });
  }
}
