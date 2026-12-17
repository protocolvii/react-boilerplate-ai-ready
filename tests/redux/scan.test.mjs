import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { readDomain, scan } from './conventions.mjs';

const article = readDomain('docs/templates/redux/basic');
const registry = "import {combineReducers as combine} from 'redux'; import data from '@/containers/Article/reducer.js'; export default combine({article:data})";
const request = "import {request as send} from '@/utils/api'; send({method:'GET',endpoint:'/article'})";
const operation = (method, path, tag = '文章') => ({ method, path, operation: { tags: [tag], responses: {} } });
const ops = new Map([
  ['listArticles', operation('GET', '/article')],
  ['getArticle', operation('GET', '/article/{slug}')],
  ['createArticle', operation('POST', '/article')],
  ['updateArticle', operation('PUT', '/article/{slug}')],
  ['deleteArticle', operation('DELETE', '/article/{slug}')]
]);

function run(files, { reducers = registry, domains = {}, operations = ops, auth, domain = 'Article' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'redux-'));
  const write = (file, source) => {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, source);
    return path;
  };
  try {
    for (const [file, source] of Object.entries(files)) write(join('src/containers', domain, file), source);
    if (auth) write('src/utils/auth/index.js', auth);
    const reducersPath = write('src/reducers.js', reducers);
    write('src/config.js', "const prod={apiUrl:'https://api.yourdomain.com'}");
    const policyPath = write('api-policy.json', JSON.stringify({ defaultMode: 'managed', domains }));
    return scan(join(root, 'src/containers'), { ops: operations, policyPath, reducersPath }).filter(d => d.startsWith('ERROR '));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
function expectCodes(errors, ...codes) {
  assert.deepEqual(errors.map(e => e.split(' ')[1]).sort(), codes.sort(), errors.join('\n'));
}

for (const file of ['index.jsx', 'hooks.js', 'nested/service.js']) {
  test(file + ' 无四文件也能发现直接请求', () => {
    const errors = run({ [file]: request.replace('@/utils/api', file.includes('/') ? '../../../utils/api/index.js' : '../../utils/api') }, { reducers: '' });
    expectCodes(errors, 'R01', 'R04', 'R05');
    assert.match(
      errors.find(e => e.includes(' R04 ')),
      /api\.js.*actions\.js.*reducer\.js.*selectors\.js/
    );
  });
}

test('缺文件与 action 直接请求分别报错', () => {
  expectCodes(run({ 'api.js': request }), 'R04');
  expectCodes(run({ ...article, 'actions.js': article['actions.js'] + '\n' + request }), 'R02');
  expectCodes(run({ ...article, 'index.js': request }), 'R01');
});
test('页面直接调用领域 API，支持别名与命名空间', () => {
  expectCodes(run({ ...article, 'index.js': "import {getArticleListApi as load} from './api'; load()" }), 'R03');
  expectCodes(run({ ...article, 'views/index.jsx': "import * as api from '@/containers/Article/api.js'; api.getArticleDetailApi(1)" }), 'R03');
});
test('注册必须使用对应 reducer 和正确节点', () => {
  for (const reducers of [registry.replace('{article:data}', '{}'), registry.replace('article:data', 'other:data'), registry.replace('article:data', 'article:other')]) expectCodes(run(article, { reducers }), 'R05');
  expectCodes(run(article));
});
test('静态、属性、复用其他领域、未调用的导入和同名函数不触发', () => {
  expectCodes(
    run(
      {
        'index.jsx':
          "import {request} from '@/utils/api'; import {getMyInfo} from '../User/actions'; import {selectUser} from '../User/selectors'; const Page=({title})=>{dispatch(getMyInfo()); return <div>{title}{useSelector(selectUser)}</div>}; function f(request){request()}",
        'hooks.js': 'function request(){return [1]} request()',
        'preview.js': "fetch('/__design-project'); fetch('/icons/a.svg')"
      },
      { reducers: '' }
    )
  );
});
test('原生后端请求与外部域仍受分层约束', () => {
  for (const url of ['/api/article', 'https://api.yourdomain.com/article']) expectCodes(run({ ...article, 'index.js': "fetch('" + url + "')" }), 'R01');
  expectCodes(run({ ...article, 'index.js': "fetch('/api/'+path)" }), 'R01', 'C02');
  expectCodes(run({ 'index.js': request.replace('/article', '/unknown') }, { domains: { Article: 'external' }, reducers: '' }), 'R01', 'R04', 'R05');
});
function api(options) {
  return { ...article, 'api.js': article['api.js'] + "\nfunction extra(id){const base='/art'+'icle'; const opts=" + options + '; return request(opts)}' };
}
test('优先使用 url，忽略查询，联合检查方法和路径且不按操作名放行', () => {
  expectCodes(run(api("{method:'GET',endpoint:base+'?q='+id}")));
  expectCodes(run(api("{method:'get',endpoint:'/wrong',url:'/api'+base+'?x=2'}")));
  expectCodes(run(api("{method:'GET',endpoint:base,url:'/wrong'}")), 'C01');
  expectCodes(run(api("{method:'PATCH',endpoint:base}")), 'C01');
  expectCodes(run(api("{method:'GET',endpoint:`/article/${id}/extra`}")), 'C01');
  expectCodes(run({ ...article, 'api.js': article['api.js'].replace("'/article'", "'/wrong'") }), 'C01');
});
test('固定路径优先，动态段不能匹配固定路径，首标签决定策略', () => {
  const operations = new Map([...ops, ['fixed', operation('POST', '/article/top', '专题')]]);
  const files = api("{method:'GET',endpoint:'/article/top'}");
  expectCodes(run(files, { operations }), 'C01');
  expectCodes(run(files, { operations, domains: { 专题: 'external' } }));
  operations.delete('getArticle');
  expectCodes(run(article, { operations }), 'C01');
});
test('不可解析的请求与契约缺失区分', () => {
  for (const options of ['{method:verb(),endpoint:base}', "{method:'GET',url:path(),endpoint:base}", "{method:'GET',endpoint:choose()}"]) expectCodes(run(api(options)), 'C02');
});
test('仅鉴权工具的指定调用豁免', () => {
  const auth = "import {refreshTokenApi} from '../../containers/Auth/api'; const refreshAuth=()=>refreshTokenApi()";
  expectCodes(run(article, { auth }));
  expectCodes(run(article, { auth: auth.replace('refreshAuth', 'other') }), 'R03');
  expectCodes(run(article, { auth: auth.replaceAll('refreshTokenApi', 'logoutApi') }), 'R03');
});

test('鉴权、用户和开发工具目录仍检查新增业务请求', () => {
  for (const domain of ['Auth', 'User', 'DesignPlayground']) {
    expectCodes(run({ 'nested/view.js': request }, { domain, reducers: '' }), 'R01', 'R04', 'R05');
  }
});
