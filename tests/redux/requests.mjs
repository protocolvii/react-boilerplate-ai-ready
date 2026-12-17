import { dirname, resolve } from 'node:path';
import { evaluate, fields, walk } from './ast.mjs';

// 按词法作用域收集声明，避免把同名参数或局部函数当作导入调用。
function bind(scope, pattern, value) {
  if (!pattern) return;
  if (pattern.type === 'Identifier') scope.set(pattern.name, value);
  if (pattern.type === 'AssignmentPattern') bind(scope, pattern.left);
  if (pattern.type === 'RestElement') bind(scope, pattern.argument);
  for (const item of pattern.elements ?? []) bind(scope, item);
  for (const prop of pattern.properties ?? []) bind(scope, prop.value ?? prop.argument);
}

function localScope(node, outer) {
  const scope = new Map(outer);
  for (const param of node.params ?? []) bind(scope, param);
  if (node.type === 'CatchClause') bind(scope, node.param);
  if (node.type === 'FunctionExpression') bind(scope, node.id);
  if (Array.isArray(node.body))
    for (const stmt of node.body) {
      const decl = stmt.declaration ?? stmt;
      if (decl.type === 'VariableDeclaration') for (const v of decl.declarations) bind(scope, v.id, decl.kind === 'const' ? v.init : undefined);
      else if (decl.id) bind(scope, decl.id);
    }
  return scope;
}

function imported(callee, imports, scope) {
  const member = callee.type === 'MemberExpression';
  const id = member ? callee.object : callee;
  if (id.type !== 'Identifier' || scope.has(id.name)) return;
  const entry = imports.get(id.name);
  if (!entry) return;
  if (!member) return entry;
  if (entry.name === '*') return { ...entry, name: callee.computed ? evaluate(callee.property, scope) : callee.property.name };
}

export function modulePath(src, file, path) {
  if (!path.startsWith('.') && !path.startsWith('@/')) return;
  return (path.startsWith('@/') ? resolve(src, path.slice(2)) : resolve(dirname(file), path)).replace(/\.jsx?$/, '');
}

export function* calls(info) {
  // walk 按深度优先遍历，使用节点结束位置退出作用域。
  const stack = [{ end: Infinity, scope: new Map() }];
  const functions = new Map([...info.bindings].map(([name, node]) => [node, name]));
  for (const node of walk(info.tree)) {
    while (node.start >= stack.at(-1).end) stack.pop();
    const { scope, owner } = stack.at(-1);
    const fn = node.type.includes('Function');
    if (fn || ['Program', 'BlockStatement', 'CatchClause'].includes(node.type)) {
      stack.push({ end: node.end, scope: localScope(node, scope), owner: fn ? (node.id?.name ?? functions.get(node)) : owner });
    }
    if (node.type !== 'CallExpression') continue;
    const { callee } = node;
    const entry = imported(callee, info.imports, scope);
    const globalFetch = callee.name === 'fetch' && !scope.has('fetch') && !info.imports.has('fetch');
    const windowFetch = ['window', 'globalThis'].includes(callee.object?.name) && !scope.has(callee.object.name) && callee.property?.name === 'fetch' && !callee.computed;
    yield { node, scope, owner, entry, native: globalFetch || windowFetch };
  }
}

// 模板参数只允许占据一个完整路径段。未解析的拼接不能按模板参数匹配。
const dynamic = '\0';
const unresolved = '\u0001';
function urlValue(node, scope, seen = new Set()) {
  if (!node || seen.has(node)) return;
  const value = evaluate(node, scope);
  if (value !== undefined) return value;
  const next = new Set(seen).add(node);
  const read = n => urlValue(n, scope, next);
  if (node.type === 'Identifier') return read(scope.get(node.name));
  if (node.type === 'BinaryExpression' && node.operator === '+') {
    const a = read(node.left),
      b = read(node.right);
    if (typeof a === 'string' && /[?#]/.test(a)) return a;
    if (a !== undefined && b !== undefined) return String(a) + b;
    // 保留后端前缀作为 fetch 证据，未求值的拼接不当作确定路径。
    if (typeof a === 'string') return a + unresolved;
  }
  if (node.type === 'TemplateLiteral') {
    let result = node.quasis[0].value.cooked;
    for (const [i, expr] of node.expressions.entries()) {
      result += (read(expr) ?? dynamic) + node.quasis[i + 1].value.cooked;
    }
    return result;
  }
}

export function backendOrigins(config) {
  const origins = new Set();
  for (const node of walk(config?.tree)) {
    if (node.type !== 'Property' || !['apiUrl', 'proxyTarget'].includes(node.key.name ?? node.key.value)) continue;
    const url = evaluate(node.value, config.bindings);
    if (typeof url === 'string' && /^https?:\/\//.test(url)) origins.add(new URL(url).origin);
  }
  return origins;
}

export function requestInfo({ node, scope, native }, origins) {
  const options = node.arguments[native ? 1 : 0];
  const obj = fields(options, scope);
  const keys = obj?.keys;
  const method = native && (!options || (obj && !obj.unknown && !keys.has('method'))) ? 'GET' : evaluate(keys?.get('method'), scope);
  let url;
  if (native) url = urlValue(node.arguments[0], scope);
  else if (keys?.has('url')) url = urlValue(keys.get('url'), scope);
  if (!native && ((!obj?.unknown && !keys?.has('url')) || url === '' || url === null)) url = urlValue(keys?.get('endpoint'), scope);
  const raw = typeof url === 'string' ? url.split(/[?#]/)[0] : '';
  const origin = raw.match(/^https?:\/\/[^/]+/)?.[0];
  const pathname = origin ? raw.slice(origin.length) : raw;
  const prefix = /^\/api(?=\/|$)/;
  if (native && !prefix.test(pathname) && !origins.has(origin)) return;
  const path = pathname === '/api' ? '/' : pathname.replace(prefix, '');
  const segments = path.split('/');
  if (!path.startsWith('/') || path.includes(unresolved) || segments.some(s => s.includes(dynamic) && s !== dynamic) || typeof method !== 'string' || !method.trim()) return {};
  return { method: method.toUpperCase(), path, segments };
}

export function checkContract(request, domain, ops, policy, report) {
  const { method, path, segments } = request;
  // 先决定最具体的路径，再核对方法，避免参数路由掩盖固定路径的方法错误。
  let best = -1;
  let matches = [];
  if (path)
    for (const op of ops.values()) {
      const parts = op.path.split('/');
      if (parts.length !== segments.length) continue;
      let fixed = 0;
      const match = parts.every((part, i) => {
        if (/^\{[^/{}]+\}$/.test(part)) return Boolean(segments[i]);
        fixed++;
        return part === segments[i];
      });
      if (!match || fixed < best) continue;
      if (fixed > best) matches = [];
      best = fixed;
      matches.push(op);
    }
  if (matches.some(op => op.method === method)) return;
  const tag = matches[0]?.operation?.tags?.[0] ?? domain;
  if ((policy.domains[tag] ?? policy.defaultMode) === 'external') return;
  if (!path) report('C02', '无法静态解析请求方法或路径', '改用可静态解析的写法或按文件、函数和原因登记例外');
  else report('C01', method + ' ' + path.replaceAll(dynamic, '{参数}'), 'OpenAPI 声明对应方法和路径');
}
