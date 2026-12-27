import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRegistry, registrationErrors } from './error-codes.mjs';

const system = [{ errcode: 400001, key: 'PARAM_REQUIRED', http: 400 }];
const article = { errcode: 100001, key: 'ARTICLE_MISSING', meaning: '文章不存在', http: 404, category: 'RESOURCE', status: 'active' };
const { registered } = checkRegistry(system, [article]);

test('项目码可省略 trigger 和 tags，也可保留废弃记录', () => {
  assert.deepEqual(checkRegistry(system, [article, { ...article, errcode: 100002, key: 'ARTICLE_BLOCKED', status: 'deprecated', trigger: '已发布', tags: ['article'] }]).errors, []);
});

for (const [field, values] of Object.entries({
  errcode: [undefined, 0, -1, 1.5, '100001', 100403, 100404, 400000, 400999, 400555],
  key: [undefined, '', '  ', 'bad-key', 'A__B', 'PARAM_REQUIRED'],
  meaning: [undefined, ' ', 1],
  http: [undefined, 399, 600, 400.5, '404'],
  category: [undefined, 'OTHER'],
  status: [undefined, 'disabled'],
  tags: ['article', [1]],
  trigger: [42]
})) {
  test(`项目登记表拒绝非法 ${field}`, () => {
    for (const value of values) {
      const { errors } = checkRegistry(system, [{ ...article, [field]: value }]);
      assert.match(errors.join('\n'), new RegExp('\\b' + field + '\\b'), String(value));
    }
  });
}
test('项目 key 和号码独立判重', () => {
  const { errors } = checkRegistry(system, [article, { ...article, errcode: 100002 }, { ...article, key: 'OTHER_CODE' }]);
  assert.match(errors[0], /key .*重复/);
  assert.match(errors[1], /errcode .*重复/);
});

const wide = { type: 'integer' };
const fixed = { const: 400001 };
const body = errcode => ({ type: 'object', required: ['errcode'], properties: { errcode } });
const response = schema => ({ content: { 'application/json': { schema } } });
const refs = { '#/base': body(wide), '#/codes': { enum: [400001] } };
function check(res, status = 400, legacy = false) {
  const operation = { responses: { [status]: res }, 'x-legacy': legacy };
  return registrationErrors([['example', { operation }]], registered, { resolveRef: ref => refs[ref], resolveResponse: value => value });
}

for (const [name, res, pattern] of [
  ['任意整数', response(body(wide)), /const\/enum/],
  ['未登记码', response(body({ const: 100999 })), /100999 未登记/],
  ['缺少 content', {}, /content/],
  ['空 content', { content: {} }, /content/],
  ['某个媒体类型缺 schema', { content: { ...response(body(fixed)).content, 'text/plain': {} } }, /text\/plain .*schema/],
  ['缺少 required', response({ ...body(fixed), required: ['errmsg'] }), /required/],
  ['anyOf 混宽类型', response(body({ anyOf: [fixed, wide] })), /anyOf.*改用/],
  ['响应 oneOf 混宽类型', response({ oneOf: [body(fixed), body(wide)] }), /oneOf.*改用/],
  ['空交集', response(body({ allOf: [fixed, { enum: [100001] }] })), /非空/]
]) {
  test(`错误响应拒绝${name}`, () => assert.match(check(res).join('\n'), pattern));
}

test('按登记 HTTP 匹配具体状态，禁止范围和默认响应', () => {
  assert.match(check(response(body(fixed)), 409)[0], /409 .*400001 .*HTTP.*400/);
  assert.deepEqual(check(response(body({ const: 100001 })), 404), []);
  for (const status of ['4XX', '5XX', 'default']) assert.match(check(response(body(fixed)), status)[0], /具体 HTTP/);
});

test('公共基类提供 required 和整数类型，allOf 通过引用限定 enum', () => {
  const schema = { allOf: [{ $ref: '#/base' }, { properties: { errcode: { $ref: '#/codes' } } }] };
  assert.deepEqual(check(response(schema)), []);
});

test('历史标记不能绕过限定、登记和响应形状检查', () => {
  assert.match(check(response(body(wide)), 400, true)[0], /const\/enum/);
  assert.match(check(response(body({ const: 400 })), 400, true)[0], /未登记/);
  assert.match(check(response(body(wide)), 400, 'true')[0], /const\/enum/);
  assert.match(check({}, 400, true)[0], /content/);
  assert.match(check(response({ ...body(wide), required: [] }), 400, true)[0], /required/);
});
