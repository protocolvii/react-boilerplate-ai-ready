const modes = ['managed', 'external'];
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function parsePolicy(source) {
  const policy = JSON.parse(source);
  if (!isObject(policy) || !modes.includes(policy.defaultMode)) {
    throw new Error('defaultMode 必须是 managed 或 external');
  }
  if (!isObject(policy.domains)) throw new Error('domains 必须是对象');
  for (const [domain, mode] of Object.entries(policy.domains)) {
    if (!domain.trim()) throw new Error('domains 的域名不能为空');
    if (!modes.includes(mode)) throw new Error(`domains.${domain} 必须是 managed 或 external`);
  }
  return policy;
}

export function policyErrors({ defaultMode, domains }, operations, routes) {
  const errors = [];
  const external = new Map();
  for (const [id, { operation }] of operations) {
    const domain = Array.isArray(operation.tags) && operation.tags[0];
    if (typeof domain !== 'string' || !domain.trim()) {
      errors.push(`${id} 缺少有效的第一个 tag，无法判定业务域`);
      continue;
    }
    const mode = Object.hasOwn(domains, domain) ? domains[domain] : defaultMode;
    if (mode === 'external') {
      errors.push(`${domain} / ${id}：external 域不应维护契约`);
      external.set(id, domain);
    }
  }
  for (const { operationId: id, prototype } of routes) {
    if (external.has(id)) errors.push(`${external.get(id)} / ${id}：external 域不应维护 Mock 路由`);
    if (prototype === true) {
      if (operations.has(id)) errors.push(`${id}：原型 Mock 不得有对应的 OpenAPI 操作`);
    } else if (!operations.has(id)) {
      errors.push(`${id}：普通 Mock 路由缺少契约，无法判定业务域`);
    }
  }
  return errors;
}
