import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { parsePolicy } from '../../scripts/api-policy.mjs';
import { contract, operations } from '../contract/load-contract.mjs';
import { evaluate, fields, moduleInfo, walk } from './ast.mjs';
import { mapping, names, recognize } from './naming.mjs';
import { backendOrigins, calls, checkContract, modulePath, requestInfo } from './requests.mjs';

const files = ['api.js', 'actions.js', 'reducer.js', 'selectors.js'];
const pagination = ['items', 'page', 'per_page', 'record_count', 'page_count'];
const stages = ['REQUEST', 'SUCCESS', 'FAILURE'];
const warnings = new Set(['E03', 'S04', 'U01', 'U02']);
const exceptions = [
  { path: 'src/utils/auth/index.js', rule: 'R03', owner: 'refreshAuth', names: ['refreshTokenApi'], reason: '令牌刷新期间避免递归鉴权' },
  { path: 'src/containers/Auth/actions.js', rule: 'U02', names: ['saveAuth', 'setLoginBackPath', 'submit', 'error', 'login', 'refreshAuthToken', 'logout', 'resetState', 'changePassword'], reason: '会话与鉴权操作不属于资源 CRUD' },
  { path: 'src/containers/Auth/api.js', rule: 'U02', names: ['loginApi', 'refreshTokenApi', 'logoutApi', 'changePasswordApi'], reason: '历史授权与密码接口' },
  { path: 'src/containers/User/actions.js', rule: 'U02', names: ['getMyInfo', 'setMainMenuCollapsed'], reason: '当前用户与菜单偏好不属于资源 CRUD' },
  { path: 'src/containers/User/api.js', rule: 'U02', names: ['getMyInfoApi'], reason: '当前用户单例接口' }
];

export function readDomain(dir) {
  return Object.fromEntries(files.filter(file => existsSync(join(dir, file))).map(file => [file, readFileSync(join(dir, file), 'utf8')]));
}

function parseSource(file, source, diagnostics) {
  try {
    return moduleInfo(source);
  } catch (err) {
    if (!(err instanceof SyntaxError)) throw err;
    diagnostics.push(`ERROR PARSE ${file}:${err.lineNumber}:${err.column} 实际 ${err.message}，期望 有效的 JavaScript`);
  }
}

function* scripts(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* scripts(path);
    else if (/\.jsx?$/.test(entry.name)) yield path;
  }
}

function registrations(info, src, file) {
  const registered = new Map();
  if (!info) return registered;
  for (const { entry, node, scope } of calls(info)) {
    if (entry?.path !== 'redux' || entry.name !== 'combineReducers') continue;
    const obj = fields(node.arguments[0], scope);
    for (const [key, value] of obj?.keys ?? []) {
      const reducer = info.imports.get(value.name);
      if (reducer?.name === 'default' && !scope.has(value.name)) registered.set(key, modulePath(src, file, reducer.path));
    }
  }
  return registered;
}

export function scan(root = 'src/containers', { ops = operations, spec = contract, policyPath = join(root, '../../api-policy.json'), reducersPath = join(root, '../reducers.js') } = {}) {
  const diagnostics = [];
  const src = resolve(root, '..');
  const policy = existsSync(policyPath) ? parsePolicy(readFileSync(policyPath, 'utf8')) : { domains: {}, defaultMode: 'managed' };
  const parse = file => (existsSync(file) ? parseSource(file, readFileSync(file, 'utf8'), diagnostics) : undefined);
  const registered = registrations(parse(reducersPath), src, reducersPath);
  const origins = backendOrigins(parse(join(src, 'config.js')));
  const auth = join(src, 'utils/auth/index.js');
  function inspect(file, info, dir) {
    if (!info) return false;
    const local = dir && relative(dir, file);
    const path = join('src', relative(src, file));
    let evidence = false;
    for (const call of calls(info)) {
      const { entry, node, owner, native } = call;
      const target = entry && modulePath(src, file, entry.path);
      const report = (rule, actual, expected) => {
        if (owner && exceptions.some(e => e.path === path && e.rule === rule && e.owner === owner && e.names.includes(native ? 'fetch' : entry?.name) && e.reason)) return;
        const { line, column } = node.loc.start;
        diagnostics.push(`ERROR ${rule} ${file}:${line}:${column + 1} 实际 ${actual}，期望 ${expected}`);
      };
      if (target && dirname(dirname(target)) === resolve(root) && basename(target) === 'api' && local !== 'actions.js' && local !== 'api.js') {
        evidence = true;
        report('R03', entry.name, '通过 dispatch 调用领域 action');
        continue;
      }
      if (!dir) continue;
      const project = entry?.name === 'request' && [join(src, 'utils/api'), join(src, 'utils/api/index')].includes(target);
      if (!native && !project) continue;
      const request = requestInfo(call, origins);
      if (!request) continue;
      evidence = true;
      if (local !== 'api.js' || native) report(local === 'actions.js' ? 'R02' : 'R01', native ? 'fetch' : 'request', '在领域 api.js 中使用项目 request');
      checkContract(request, basename(dir), ops, policy, report);
    }
    return evidence;
  }
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = join(root, entry.name);
    let evidence = false;
    const modules = new Map();
    const present = new Set();
    for (const file of scripts(dir)) {
      const info = parse(file);
      if (inspect(file, info, dir)) evidence = true;
      const local = relative(dir, file);
      if (files.includes(local)) {
        present.add(local);
        if (info) modules.set(local, info);
      }
    }
    if (evidence) {
      const missing = files.filter(file => !present.has(file));
      if (missing.length) diagnostics.push(`ERROR R04 ${dir}:1:1 实际缺少 ${missing.join(', ')}，期望领域四文件完整`);
      const { key } = names(entry.name);
      if (registered.get(key) !== resolve(dir, 'reducer')) diagnostics.push(`ERROR R05 ${reducersPath}:1:1 实际未正确注册 ${entry.name}，期望 combineReducers 的 ${key} 使用该领域默认 reducer`);
    }
    if (modules.size) checkModules(entry.name, modules, { dir, ops, spec }, diagnostics);
  }
  inspect(auth, parse(auth));
  return diagnostics;
}

function contractPage(list, api, ops, spec) {
  const endpoints = new Set();
  for (const node of walk(api?.bindings.get(list.api))) {
    if (node.callee?.name === 'request') {
      const options = fields(node.arguments[0], api.bindings);
      const path = evaluate(options?.keys.get('endpoint'), api.bindings);
      if (path) endpoints.add(path);
    }
  }
  const match = [...ops.values()].find(op => op.method === 'GET' && endpoints.has(op.path)) ?? ops.get(list.id);
  function resolve(value) {
    return value?.$ref?.startsWith('#/')
      ? value.$ref
          .slice(2)
          .split('/')
          .reduce((obj, key) => obj?.[key], spec)
      : value;
  }
  function properties(schema, seen = new Set()) {
    const obj = resolve(schema);
    if (!obj || seen.has(obj)) return [];
    seen.add(obj);
    return [...Object.keys(obj.properties ?? {}), ...(obj.allOf ?? []).flatMap(part => properties(part, seen))];
  }
  return Object.entries(match?.operation.responses ?? {}).some(([status, response]) => {
    const keys = properties(resolve(response)?.content?.['application/json']?.schema);
    return /^2/.test(status) && pagination.every(k => keys.includes(k));
  });
}

function reducerPage(file) {
  if (!file) return false;
  const complete = keys => pagination.every(k => keys.has(k));
  for (const node of walk(file.tree)) {
    let initial;
    if (node.callee?.name === 'createReducer') initial = node.arguments[1];
    if (node.type === 'VariableDeclarator' && /^(initial|defaultState)/i.test(node.id.name)) initial = node.init;
    if (node.type === 'AssignmentPattern') initial = node.right;
    if (initial) {
      const obj = fields(initial, file.bindings);
      if (obj && (complete(obj.keys) || [...obj.keys.values()].some(v => complete(fields(v, file.bindings)?.keys ?? new Map())))) return true;
    }
    if ((node.key?.name ?? node.key?.value) !== 'SUCCESS') continue;
    const assigned = new Set();
    for (const item of walk(node.value)) {
      if (item.type === 'AssignmentExpression') assigned.add(item.left.property?.name);
      if (item.type === 'ObjectExpression' && complete(fields(item, file.bindings).keys)) return true;
    }
    if (complete(assigned)) return true;
  }
  return false;
}

function phases(fn, bindings, report) {
  const scope = new Map(bindings);
  const calls = [];
  for (const node of walk(fn)) {
    if (node.type === 'VariableDeclarator') scope.set(node.id.name, node.init);
    if (node.callee?.name === 'dispatch') calls.push(node);
  }
  const actions = [];
  for (const call of calls) {
    const obj = fields(call.arguments[0], scope);
    if (!obj) continue;
    const sub = evaluate(obj.keys.get('subType'), scope);
    if (!stages.includes(sub)) {
      if (obj.keys.has('subType') || obj.unknown) report('U01', call, '动态阶段', '可解析的 subType');
      continue;
    }
    actions.push({ call, sub, ...obj, type: obj.keys.get('type') });
  }
  const race = actions.some(a => a.keys.has('requestId'));
  const missingId = a => !a.keys.has('requestId') || a.keys.get('requestId').name === 'undefined' || a.keys.get('requestId').value === null;
  const all = stages.every(s => actions.some(a => a.sub === s));
  const types = new Set();
  for (const a of actions) {
    const type = evaluate(a.type, scope);
    const mismatch = type !== undefined && types.size > 0 && !types.has(type);
    if (type !== undefined) types.add(type);
    if (a.unknown || (a.type && type === undefined)) report('U01', a.call, a.sub, '可解析的阶段属性');
    if (race && ((!a.unknown && (!a.type || missingId(a))) || mismatch)) report('A02', a.call, a.sub + ' ' + [...types].join('/'), '各阶段同 type 且含 requestId');
  }
  if (race && !all) report(calls.length === actions.length ? 'A02' : 'U01', fn, actions.map(a => a.sub).join('/'), stages.join('/'));
  if (!race && all && types.size === 1 && actions.every(a => !a.unknown && evaluate(a.type, scope) !== undefined)) report('A01', fn, '手写三阶段 thunk', 'createActionAsync');
  return actions;
}

function checkOperations(file, isApi, rows, domain, report) {
  const match = name => typeof name === 'string' && recognize(name, rows, domain);
  const { bindings, imports } = file;
  const exported = new Set(file.exports.values());
  const checked = new Set();
  function requireExport(name, node) {
    if (!file.exports.has(name) && file.exports.get('default') !== name && !file.uncertain.some(n => n.source)) report('E02', node, name, '公开导出 ' + name);
  }
  function checkConstant(name, row, node) {
    if (checked.has(name)) return;
    checked.add(name);
    if (name !== row.constant) report('N03', file.identifiers.get(name) ?? node, name, row.constant);
    const value = bindings.get(name);
    if (!value) {
      if (!imports.has(name)) report('E02', node, name, '已定义的常量');
      else report('U01', node, name, '可解析的常量值');
      return;
    }
    requireExport(name, value);
    const type = evaluate(value, bindings);
    if (type === undefined) report('U01', value, name, row.type);
    else if (type !== row.type) report('N04', value, type, row.type);
  }
  for (const [name, node] of bindings) {
    if (!node) continue;
    if (!isApi && /^[A-Z][A-Z_0-9]*$/.test(name)) {
      if (/_(REQUEST|SUCCESS|FAILURE)$/.test(name) || /_(REQUEST|SUCCESS|FAILURE)$/.test(evaluate(node, bindings))) report('N07', node, name, '共用 type 和 subType');
      continue;
    }
    const creator = imports.get(node.callee?.name)?.name ?? node.callee?.name;
    const factory = ['createActionAsync', 'createAction'].includes(creator);
    const fn = node.type.includes('Function');
    if (!factory && !fn && !match(name)) continue;
    const dispatched = !isApi && fn ? phases(node, bindings, report) : [];
    const type = factory ? node.arguments[0] : dispatched[0]?.type;
    const api = factory && creator === 'createActionAsync' ? node.arguments[1] : dispatched.length ? [...walk(node)].find(n => n.callee?.name?.endsWith('Api'))?.callee : null;
    const apiName = imports.get(api?.name)?.name;
    const bound = apiName && apiName !== 'default' ? apiName : api?.name;
    const own = match(name);
    const row = own || match(type?.name) || match(bound) || match(evaluate(type, bindings));
    if (!row) {
      if (factory || exported.has(name)) report('U02', node, name, '核对非标准业务操作');
      continue;
    }
    if (isApi) {
      if (!row.api) continue;
      if (name !== row.api) report('N02', file.identifiers.get(name) ?? node, name, row.api);
      requireExport(name, node);
      continue;
    }
    if (name !== row.action) report('N01', file.identifiers.get(name) ?? node, name, row.action);
    requireExport(name, node);
    if (!factory && !dispatched.length) {
      report('U01', node, name, '可解析的 action 绑定');
      continue;
    }
    for (const type of new Set(factory ? [node.arguments[0]] : dispatched.map(a => a.type))) {
      if (type?.type === 'Identifier') {
        checkConstant(type.name, match(type.name) || row, type);
        if (type.name !== row.constant) report('N06', type, type.name, row.constant);
      } else if (evaluate(type, bindings) !== undefined) report('N05', type, evaluate(type, bindings), row.constant);
      else report('U01', node, name, '可解析的具名常量');
    }
    if (row.api && (factory || api)) {
      if (!api || (bound && bound !== row.api)) {
        report('N06', api ?? node, bound ?? '缺 API', row.api);
        if (bound && !match(bound) && imports.get(api.name)?.path.match(/^\.\/api(\.js)?$/)) report('N02', api, bound, row.api);
      } else if (!bound) report('U01', api, '动态 API', row.api);
      else if (!imports.has(api.name) && !bindings.has(api.name)) report('E02', api, bound, '已定义的 API');
    }
  }
  if (!isApi)
    for (const [name, node] of bindings) {
      const row = match(name);
      if (row && /^[A-Z][A-Z_0-9]*$/.test(name)) checkConstant(name, row, node);
    }
}

function checkSelectors(file, domain, paged, report) {
  let found = false,
    uncertain = Boolean(file?.uncertain.length);
  for (const node of walk(file?.tree)) {
    if (node.operator === '||' && node.left.object?.type === 'Identifier' && (node.left.object.name === 'state' || node.left.property?.name === names(domain).key) && node.right.type === 'ObjectExpression' && !node.right.properties.length)
      report('S05', node, file.source.slice(node.start, node.end), '直接读取注册节点');
  }
  for (const [name, fn] of file?.bindings ?? []) {
    if (!fn) continue;
    const memo = fn.callee?.name === 'createSelector' || file.imports.get(fn.callee?.name)?.name === 'createSelector';
    const result = memo ? fn.arguments.at(-1) : fn;
    const body = result?.body;
    const value = body?.type === 'BlockStatement' ? body.body.find(s => s.type === 'ReturnStatement')?.argument : body;
    const obj = fields(value, file.bindings);
    const standard = name === 'select' + domain + 'List' || name === 'selectList';
    const combined = obj && pagination.filter(k => obj.keys.has(k)).length >= 2;
    if (!standard && !combined) continue;
    if (![...file.exports.values()].includes(name) && !file.uncertain.length) report('E02', fn, name, '公开导出 ' + name);
    if (!paged) continue;
    if (!obj && (value?.type === 'MemberExpression' || value?.type === 'Literal')) continue;
    if (!obj || obj.unknown) {
      uncertain = true;
      report('U01', fn, name, '可解析的分页组合');
      continue;
    }
    found = true;
    if (!memo) report('S02', fn, name, 'createSelector');
    const keys = [...obj.keys.keys()];
    if (!pagination.every(k => obj.keys.has(k))) report('S03', value, keys.join(',') || '{}', pagination.join(','));
    if (!obj.keys.has('isFetching') || !obj.keys.has('failed')) report('S04', value, keys.join(',') || '{}', 'isFetching,failed');
  }
  if (paged && !found && !uncertain) report('S01', file?.tree, '缺分页组合', 'select' + domain + 'List');
}

export function checkDomain(domain, sources, { dir = 'src/containers/' + domain, ops = operations, spec = contract } = {}) {
  const diagnostics = [];
  const modules = new Map();
  for (const file of files) {
    if (!(file in sources)) continue;
    const info = parseSource(join(dir, file), sources[file], diagnostics);
    if (info) modules.set(file, info);
  }
  checkModules(domain, modules, { dir, ops, spec }, diagnostics);
  return diagnostics;
}

function checkModules(domain, modules, { dir, ops, spec }, diagnostics) {
  const rows = mapping(domain);
  const reporter = file => (rule, node, actual, expected) => {
    const path = join(dir, file);
    if (exceptions.some(e => e.path === join('src/containers', domain, file) && e.rule === rule && e.names.includes(actual))) return;
    const { line, column } = node?.loc?.start ?? { line: 1, column: 0 };
    const level = warnings.has(rule) ? 'WARN' : 'ERROR';
    diagnostics.push(`${level} ${rule} ${path}:${line}:${column + 1} 实际 ${actual}，期望 ${expected}`);
  };
  for (const [file, info] of modules) {
    const report = reporter(file);
    for (const node of info.uncertain) report('U01', node, node.type, '可解析的声明或导出');
    if (file === 'reducer.js') {
      if (!info.exports.has('default') && !info.uncertain.some(n => n.source)) report('E01', info.tree, '缺默认导出', 'export default');
      for (const node of walk(info.tree)) {
        const key = node.key?.name;
        if (node.type === 'Property' && node.computed && rows.some(r => r.constant === key) && !info.imports.has(key) && !info.bindings.has(key)) report('E02', node.key, key, '已定义或导入的常量');
      }
    } else if (info.exports.has('default')) report('E03', info.bindings.get(info.exports.get('default')), 'default', '具名导出');
    for (const { node, name, path } of info.imports.values()) {
      if (!path.startsWith('./')) continue;
      const target = path.slice(2).replace(/\.js$/, '') + '.js';
      if (!files.includes(target)) continue;
      const other = modules.get(target);
      if ((name === '*' && other) || other?.uncertain.length) report('U01', node, path, '可解析的具名引用');
      else if (!other?.exports.has(name)) report('E02', node, name, target + ' 导出 ' + name);
    }
    if (file === 'api.js' || file === 'actions.js') checkOperations(info, file === 'api.js', rows, domain, report);
  }
  const api = modules.get('api.js'),
    actions = modules.get('actions.js'),
    reducer = modules.get('reducer.js');
  const list = rows[0];
  const paged = contractPage(list, api, ops, spec) || reducerPage(reducer);
  if (!paged && (actions?.bindings.has(list.action) || api?.bindings.has(list.api) || modules.get('selectors.js')?.bindings.has('select' + domain + 'List')))
    reporter(actions ? 'actions.js' : api ? 'api.js' : 'selectors.js')('U01', actions?.bindings.get(list.action) ?? api?.bindings.get(list.api), '分页证据不足', '契约或 reducer 分页五字段');
  checkSelectors(modules.get('selectors.js'), domain, paged, reporter('selectors.js'));
}
