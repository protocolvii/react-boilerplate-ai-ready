import assert from 'node:assert/strict';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { contract, operations, resolveResponse } from './load-contract.mjs';

const ajv = new Ajv2020({
  allErrors: true,
  coerceTypes: false,
  useDefaults: false,
  removeAdditional: false,
  allowUnionTypes: true
});
addFormats(ajv);

const validators = new Map();

// 仅重写引用地址，保留递归结构。
function compile(schema) {
  const root = { $defs: contract.components?.schemas ?? {}, ...schema };
  const json = JSON.stringify(root, (key, value) => (key === '$ref' ? value.replace(/^#\/components\/schemas\//, '#/$defs/') : value));
  return ajv.compile(JSON.parse(json));
}

function describeError({ instancePath, params, message, keyword }, body) {
  if (instancePath === '/errcode' && ['const', 'enum'].includes(keyword)) {
    const expected = keyword === 'const' ? [params.allowedValue] : params.allowedValues;
    return `body.errcode 实际 ${JSON.stringify(body.errcode)} 不被允许，期望 ${JSON.stringify(expected)}`;
  }
  const parts = instancePath
    .split('/')
    .slice(1)
    .map(part => part.replaceAll('~1', '/').replaceAll('~0', '~'));
  const field = params.missingProperty ?? params.additionalProperty;
  if (field !== undefined) parts.push(field);
  const path = parts.map(part => (/^\d+$/.test(part) ? `[${part}]` : `.${part}`)).join('');
  return `body${path} ${message}`;
}

export function assertApiResponse(operationId, statusCode, body) {
  const label = `contracts/openapi.yaml ${operationId} ${statusCode}`;
  const entry = operations.get(operationId);
  assert(entry, `${label} 未声明操作`);
  const { responses } = entry.operation;
  const response = resolveResponse(responses[statusCode] ?? responses[`${String(statusCode)[0]}XX`] ?? responses.default);
  assert(response, `${label} 未声明响应状态码`);
  if (Number(statusCode) === 204) {
    assert.equal(body, undefined, `${label} 不允许响应体`);
    assert(!Object.hasOwn(response, 'content'), `${label} 不允许声明 content`);
    return;
  }

  const schema = response.content?.['application/json']?.schema;
  assert(schema, `${label} 缺少响应结构`);
  if (!validators.has(schema)) validators.set(schema, compile(schema));
  const validate = validators.get(schema);
  if (!validate(body)) assert.fail(`${label}\n${validate.errors.map(error => describeError(error, body)).join('\n')}`);
}
