import { parse } from 'espree';

export function* walk(node) {
  if (!node?.type) return;
  yield node;
  for (const child of Object.values(node)) {
    if (Array.isArray(child)) {
      for (const item of child) yield* walk(item);
    } else if (child?.type) yield* walk(child);
  }
}

export function moduleInfo(source) {
  const tree = parse(source, { ecmaVersion: 'latest', sourceType: 'module', loc: true, ecmaFeatures: { jsx: true } });
  const identifiers = new Map();
  const bindings = new Map(),
    exports = new Map(),
    imports = new Map(),
    uncertain = [];
  for (const stmt of tree.body) {
    const decl = stmt.declaration ?? stmt;
    const define = (id, value) => {
      if (!id?.name) {
        uncertain.push(decl);
        return;
      }
      identifiers.set(id.name, id);
      bindings.set(id.name, value);
      if (stmt.type === 'ExportNamedDeclaration') exports.set(id.name, id.name);
    };
    if (decl.type === 'VariableDeclaration') for (const v of decl.declarations) define(v.id, v.init);
    if (decl.type === 'FunctionDeclaration' && decl.id) define(decl.id, decl);
    if (stmt.type === 'ImportDeclaration') {
      for (const spec of stmt.specifiers) {
        const name = spec.imported?.name ?? (spec.type === 'ImportDefaultSpecifier' ? 'default' : '*');
        imports.set(spec.local.name, { node: spec, name, path: stmt.source.value });
      }
    } else if (stmt.source) uncertain.push(stmt);
    else if (stmt.type === 'ExportDefaultDeclaration') {
      const local = decl.name ?? decl.id?.name ?? 'default';
      exports.set('default', local);
      if (local === 'default') bindings.set(local, decl);
    } else if (stmt.type === 'ExportNamedDeclaration') {
      for (const spec of stmt.specifiers) exports.set(spec.exported.name, spec.local.name);
    }
  }
  return { source, tree, identifiers, bindings, exports, imports, uncertain };
}

// Only follow immutable local expressions. Cycles and dynamic values remain unknown.
export function evaluate(node, env, seen = new Set()) {
  if (!node || seen.has(node)) return;
  const next = new Set(seen).add(node);
  const read = n => evaluate(n, env, next);
  if (node.type === 'Literal') return node.value;
  if (node.type === 'Identifier') return read(env.get(node.name));
  if (node.type === 'BinaryExpression' && node.operator === '+') {
    const a = read(node.left),
      b = read(node.right);
    if (a === undefined || b === undefined) return;
    if (typeof a === 'string' || typeof b === 'string') return String(a) + String(b);
    if (typeof a === 'number' && typeof b === 'number') return a + b;
  }
  if (node.type === 'TemplateLiteral') {
    let value = node.quasis[0].value.cooked;
    for (const [i, expr] of node.expressions.entries()) {
      const part = read(expr);
      if (part === undefined) return;
      value += part + node.quasis[i + 1].value.cooked;
    }
    return value;
  }
}

// Unknown spreads may override preceding properties, but not later explicit ones.
export function fields(node, env, seen = new Set()) {
  if (!node || seen.has(node)) return;
  const next = new Set(seen).add(node);
  if (node.type === 'Identifier') return fields(env.get(node.name), env, next);
  if (node.type !== 'ObjectExpression') return;
  const keys = new Map();
  let unknown = false;
  for (const prop of node.properties) {
    if (prop.type === 'SpreadElement') {
      const spread = fields(prop.argument, env, next);
      if (!spread || spread.unknown) {
        unknown = true;
        keys.clear();
      }
      for (const [k, v] of spread?.keys ?? []) keys.set(k, v);
    } else {
      const key = prop.computed ? evaluate(prop.key, env) : (prop.key.name ?? prop.key.value);
      if (key === undefined) {
        unknown = true;
        keys.clear();
      } else keys.set(key, prop.value);
    }
  }
  return { keys, unknown };
}
