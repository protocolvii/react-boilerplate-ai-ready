import { readFileSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';
import console from 'node:console';
import process from 'node:process';
import { operations } from '../tests/contract/load-contract.mjs';
import { routes } from '../vite/mock/routes.mjs';
import { changeErrors, parsePolicy, policyErrors } from './api-policy.mjs';

try {
  const policy = parsePolicy(readFileSync(new URL('../api-policy.json', import.meta.url), 'utf8'));
  const errors = [...policyErrors(operations, routes), ...changeErrors(policy, operations, fileURLToPath(new URL('../', import.meta.url)))];
  if (errors.length) throw new Error(errors.join('\n'));
  console.log(`接口维护策略检查通过（${operations.size} 个操作，${routes.length} 条 Mock 路由）`);
} catch (error) {
  console.error('接口维护策略检查失败', error.message);
  process.exitCode = 1;
}
