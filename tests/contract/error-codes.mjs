const categories = ['VALIDATION', 'AUTH', 'RESOURCE', 'BUSINESS', 'DEPENDENCY', 'INTERNAL'];
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function checkRegistry(system, project) {
  const registered = new Map(system.map(entry => [entry.errcode, entry.http]));
  const keys = new Set(system.map(entry => entry.key));
  const errors = [];
  if (!Array.isArray(project)) return { registered, errors: ['contracts/error-codes.yaml errors 必须是数组'] };
  project.forEach((entry, index) => {
    const report = message => errors.push(`contracts/error-codes.yaml errors[${index}] ${message}`);
    if (!record(entry)) return report('必须是对象');
    const { errcode, key, meaning, http, category, status, trigger, tags } = entry;
    if (!Number.isSafeInteger(errcode) || errcode <= 0) report('errcode 必须是正安全整数');
    else if ((errcode >= 400000 && errcode <= 400999) || errcode === 100403 || errcode === 100404) report(`errcode ${errcode} 占用系统保留位置`);
    else if (registered.has(errcode)) report(`errcode ${errcode} 重复`);
    else registered.set(errcode, http);
    if (typeof key !== 'string' || !/^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/.test(key)) report('key 必须使用大写字母开头的大写蛇形命名');
    else if (keys.has(key)) report(`key ${key} 与系统或项目记录重复`);
    else keys.add(key);
    if (!nonempty(meaning)) report('meaning 必须是非空字符串');
    if (!Number.isInteger(http) || http < 400 || http > 599) report('http 必须是 400–599 的整数');
    if (!categories.includes(category)) report(`category 必须属于 ${categories.join('、')}`);
    if (!['active', 'deprecated'].includes(status)) report('status 必须是 active 或 deprecated');
    if (trigger !== undefined && !nonempty(trigger)) report('trigger 必须是非空字符串');
    if (tags !== undefined && (!Array.isArray(tags) || !tags.every(nonempty))) report('tags 必须是非空字符串组成的数组');
  });
  return { registered, errors };
}

// 只展开同时生效的约束。对象与 errcode 各自沿内部引用和 allOf 查找。
function* constraints(schema, resolveRef, ancestors = new Set()) {
  if (!record(schema) || ancestors.has(schema)) throw new Error('schema 无效或存在循环引用');
  for (const keyword of ['anyOf', 'oneOf', 'not', 'if', 'then', 'else', '$dynamicRef']) {
    if (Object.hasOwn(schema, keyword)) throw new Error(`不支持 ${keyword}，请改用内部 $ref、allOf 和 const/enum`);
  }
  ancestors.add(schema);
  yield schema;
  if (Object.hasOwn(schema, '$ref')) {
    if (typeof schema.$ref !== 'string' || !schema.$ref.startsWith('#/')) throw new Error('只支持内部 $ref');
    yield* constraints(resolveRef(schema.$ref), resolveRef, ancestors);
  }
  if (Object.hasOwn(schema, 'allOf')) {
    if (!Array.isArray(schema.allOf) || !schema.allOf.length) throw new Error('allOf 必须是非空数组');
    for (const branch of schema.allOf) yield* constraints(branch, resolveRef, ancestors);
  }
  ancestors.delete(schema);
}

function declaredCodes(schema, resolveRef, legacy) {
  const parts = [...constraints(schema, resolveRef)];
  if (!parts.some(part => part.type === 'object')) throw new Error('响应必须限定 type: object');
  if (!parts.some(part => Array.isArray(part.required) && part.required.includes('errcode'))) throw new Error('required 缺少 errcode');
  const fields = parts.filter(part => Object.hasOwn(part.properties ?? {}, 'errcode'));
  if (!fields.length) throw new Error('缺少 properties.errcode');
  if (legacy) return [];

  let allowed;
  function restrict(values) {
    if (!Array.isArray(values) || !values.length || !values.every(Number.isSafeInteger)) throw new Error('const/enum 必须限定非空整数集合');
    allowed = new Set(values.filter(value => !allowed || allowed.has(value)));
  }
  for (const field of fields) {
    for (const part of constraints(field.properties.errcode, resolveRef)) {
      if (Object.hasOwn(part, 'const')) restrict([part.const]);
      if (Object.hasOwn(part, 'enum')) restrict(part.enum);
    }
  }
  if (!allowed?.size) throw new Error('请用 const/enum 限定非空错误码集合');
  return allowed;
}

export function registrationErrors(entries, registered, { resolveResponse, resolveRef }) {
  const errors = [];
  for (const [id, { operation }] of entries) {
    const legacy = operation['x-legacy'] === true;
    for (const [status, response] of Object.entries(operation.responses)) {
      if (!/^(?:[45](?:\d\d|XX)|default)$/i.test(status)) continue;
      const label = `contracts/openapi.yaml ${id} ${status}`;
      if (!legacy && !/^[45]\d\d$/.test(status)) {
        errors.push(`${label} 请按具体 HTTP 状态分别声明错误响应`);
        continue;
      }
      const content = resolveResponse(response)?.content;
      if (!record(content) || !Object.keys(content).length) {
        errors.push(`${label} 缺少非空 content`);
        continue;
      }
      for (const [type, media] of Object.entries(content)) {
        const path = `${label} ${type} body.errcode`;
        try {
          for (const code of declaredCodes(media?.schema, resolveRef, legacy)) {
            if (!registered.has(code)) errors.push(`${path} 实际 ${code} 未登记`);
            else if (registered.get(code) !== Number(status)) errors.push(`${path} 实际 ${code} 登记 HTTP 为 ${registered.get(code)}`);
          }
        } catch (error) {
          errors.push(`${path} ${error.message}`);
        }
      }
    }
  }
  return errors;
}
