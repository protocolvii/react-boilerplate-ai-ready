import assert from 'node:assert/strict';
import test from 'node:test';
import { scan } from './conventions.mjs';

test('自动发现并检查 Redux 领域', t => {
  const diagnostics = scan();
  for (const message of diagnostics) t.diagnostic(message);
  assert.equal(diagnostics.filter(message => message.startsWith('ERROR ')).length, 0, 'Redux 规范检查失败，详见诊断');
});
