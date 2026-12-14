import assert from 'node:assert/strict';
import test from 'node:test';
import { checkDomain, readDomain } from './conventions.mjs';
import { mapping, names } from './naming.mjs';

const basic = readDomain('docs/templates/redux/basic');
const race = readDomain('docs/templates/redux/requestId');
const check = sources => checkDomain('Article', sources);
const errors = results => results.filter(line => line.startsWith('ERROR '));
const codes = results => results.map(line => line.split(' ')[1]);
function change(sources, file, from, to) {
  const source = sources[file].replaceAll(from, to);
  assert.notEqual(source, sources[file]);
  return { ...sources, [file]: source };
}

test('直接解析两个完整模板', () => {
  for (const sources of [basic, race]) {
    assert.equal(Object.keys(sources).length, 4);
    for (const source of Object.values(sources)) assert.ok(source.trim());
    assert.deepEqual(check(sources), []);
  }
});

test('多词与连续大写缩略词', () => {
  for (const [domain, key, prefix] of [
    ['GasCylinder', 'gasCylinder', 'GAS_CYLINDER'],
    ['HTTPServer', 'httpServer', 'HTTP_SERVER'],
    ['UserAPIKey', 'userAPIKey', 'USER_API_KEY'],
    ['URL', 'url', 'URL']
  ]) {
    assert.deepEqual(names(domain), { domain, key, prefix });
    assert.equal(mapping(domain)[0].type, prefix + '_GET_' + prefix + '_LIST');
    const sources = Object.fromEntries(Object.entries(basic).map(([file, text]) => [file, text.replaceAll('ARTICLE', prefix).replaceAll('Article', domain).replaceAll('article', key)]));
    assert.deepEqual(checkDomain(domain, sources), []);
  }
});

const state = 'items:[],page:1,per_page:10,record_count:0,page_count:1';
const reducer = 'const initialState={' + state + '}; export default initialState;';
const ordinary = change(race, 'actions.js', ', requestId: ++sequence', '');
const cases = {
  N01: change(basic, 'actions.js', 'getArticleList =', 'listArticles ='),
  N02: change(basic, 'api.js', 'getArticleListApi', 'getListApi'),
  N03: change(basic, 'actions.js', 'GET_ARTICLE_LIST', 'LIST'),
  N04: change(basic, 'actions.js', "prefix = 'ARTICLE'", "prefix = 'ART'"),
  N05: change(basic, 'actions.js', '(GET_ARTICLE_LIST,', "('ARTICLE_GET_ARTICLE_LIST',"),
  N06: change(basic, 'actions.js', '(GET_ARTICLE_LIST, getArticleListApi)', '(GET_ARTICLE_DETAIL, getArticleDetailApi)'),
  N07: { 'actions.js': "export const GET_ARTICLE_LIST_SUCCESS='ARTICLE_GET_ARTICLE_LIST_SUCCESS'" },
  E01: { 'reducer.js': 'export const reducer = () => ({});' },
  E02: change(basic, 'api.js', 'export const getArticleListApi', 'const getArticleListApi'),
  S01: { 'reducer.js': reducer },
  S02: { 'reducer.js': reducer, 'selectors.js': 'export const selectList = state => ({' + state + '})' },
  S03: change(basic, 'selectors.js', 'page_count: data.page_count,', ''),
  S05: { 'selectors.js': 'export const selectArticle = state => state.article || {}' },
  A01: ordinary,
  A02: change(race, 'actions.js', "...base, subType: 'FAILURE'", "type: GET_ARTICLE_LIST, subType: 'FAILURE'"),
  PARSE: { 'actions.js': 'export const =' }
};
for (const [code, sources] of Object.entries(cases))
  test(code, () => {
    const results = check(sources);
    assert.ok(codes(errors(results)).includes(code), results.join('\n'));
    for (const line of results) assert.match(line, /^(ERROR|WARN) \w+ src\/containers\/Article\/\w+\.js:\d+:\d+ 实际 .+，期望 .+/);
  });

for (const [code, sources] of Object.entries({
  E03: { 'api.js': 'const createArticleApi=()=>{}; export default createArticleApi' },
  S04: change(basic, 'selectors.js', 'failed: data.listFailed', ''),
  U01: change(basic, 'actions.js', "prefix = 'ARTICLE'", 'prefix = dynamic()'),
  U02: { 'actions.js': 'export const publishArticle=createAction(PUBLISH_ARTICLE)' }
}))
  test(code + ' 仅警告', () => {
    const results = check(sources);
    assert.deepEqual(errors(results), []);
    assert.ok(codes(results).includes(code));
  });

test('契约引用、成功赋值、证据不足分别判定', () => {
  const spec = { components: { schemas: { Page: { properties: { items: {}, page: {}, per_page: {}, record_count: {}, page_count: {} } } } } };
  const operation = { responses: { 200: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Page' } } } } } };
  const ops = new Map([['listArticles', { method: 'GET', path: '/article', operation }]]);
  assert.deepEqual(codes(checkDomain('Article', { 'api.js': basic['api.js'] }, { ops, spec })), ['S01']);
  assert.deepEqual(codes(check({ 'reducer.js': 'export default {SUCCESS(){draft.items=[];draft.page=1;draft.per_page=1;draft.page_count=1;draft.record_count=1}}' })), ['S01']);
  assert.deepEqual(codes(check({ 'api.js': basic['api.js'] })), ['U01']);
});

test('常量拼接、末尾导出与裁剪', () => {
  const sources = { 'actions.js': "const prefix='ARTICLE'; const CLEAR_ARTICLE_LIST=prefix+'_CLEAR_ARTICLE_LIST'; const clearArticleList=createAction(CLEAR_ARTICLE_LIST); export {clearArticleList,CLEAR_ARTICLE_LIST}" };
  assert.deepEqual(check(sources), []);
  assert.deepEqual(check({ 'selectors.js': 'export const selectArticle=state=>state.article' }), []);
  assert.deepEqual(codes(check({ 'actions.js': "export * from './other'" })), ['U01']);
});

test('竞态阶段覆盖 type，普通临时 thunk 不算三阶段', () => {
  assert.ok(codes(check(change(race, 'actions.js', "...base, subType: 'SUCCESS'", "...base, type: GET_ARTICLE_DETAIL, subType: 'SUCCESS'"))).includes('A02'));
  assert.deepEqual(errors(check({ 'actions.js': 'export const upload = file => (dispatch,getState)=>uploadApi(file,dispatch,getState)' })), []);
});
test('跨文件缺导出和多个错误同时报告', () => {
  const results = check({ ...cases.E01, 'actions.js': "import {missing} from './api'; export const LIST='BAD'" });
  for (const rule of ['E01', 'E02', 'N03', 'N04']) assert.ok(codes(results).includes(rule));
});
test('历史例外不屏蔽同文件新增操作或其他规则', () => {
  for (const domain of ['User', 'Auth']) {
    const results = checkDomain(domain, { 'actions.js': "export const clearError=createAction('BAD'); export const custom=createAction(CUSTOM)" });
    assert.deepEqual(codes(results), ['N05', 'U02']);
  }
});

test('缩写、跨操作绑定与单字段 selector', () => {
  for (const [full, short] of [
    ['CLEAR_ARTICLE_LIST', 'CLEAR'],
    ['CREATE_ARTICLE', 'CREATE'],
    ['GET_ARTICLE_LIST', 'ARTICLE_LIST']
  ]) {
    assert.ok(codes(check(change(basic, 'actions.js', full, short))).includes('N03'));
  }
  assert.ok(codes(check(change(basic, 'actions.js', 'GET_ARTICLE_LIST, getArticleListApi', 'GET_ARTICLE_LIST, getArticleDetailApi'))).includes('N06'));
  assert.deepEqual(codes(check({ 'reducer.js': reducer, 'selectors.js': 'export const selectArticleList=state=>state.article.items' })), ['S01']);
  assert.deepEqual(check({ 'selectors.js': 'export const selectOptions=createSelector(selectArticle,data=>data.options || {})' }), []);
});

test('静态 type 拼接与动态绑定', () => {
  const sources = change(basic, 'actions.js', '`${prefix}_GET_ARTICLE_LIST`', "prefix + '_GET_' + 'ARTICLE_LIST'");
  assert.deepEqual(check(sources), []);
  const dynamic = change(basic, 'actions.js', '(GET_ARTICLE_LIST,', '(chooseType(),');
  assert.deepEqual(codes(check(dynamic)), ['U01']);
  const spread = change(race, 'actions.js', "...base, subType: 'SUCCESS'", "...dynamic(), subType: 'SUCCESS'");
  assert.deepEqual(errors(check(spread)), []);
  assert.ok(codes(check(spread)).includes('U01'));
});

test('别名导入、嵌套初值与 reducer 漏引常量', () => {
  const aliased = change(basic, 'selectors.js', 'createSelector', 'combine');
  aliased['selectors.js'] = aliased['selectors.js'].replace('{ combine }', '{ createSelector as combine }');
  assert.deepEqual(check(aliased), []);
  assert.deepEqual(codes(check({ 'reducer.js': 'const initialState={list:{' + state + '}};export default createReducer({[GET_ARTICLE_LIST](){}},initialState)' })), ['E02', 'S01']);
});
