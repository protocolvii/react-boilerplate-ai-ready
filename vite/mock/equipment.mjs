import { randomUUID } from 'node:crypto';
import { fail, readJson, token } from './helpers.mjs';

function seed() {
  const names = ['温度传感器', '压力计', '流量计', '振动监测仪'];
  const items = Array.from({ length: 24 }, (_, i) => ({
    id: i + 1,
    uuid: randomUUID(),
    code: 'EQ-' + String(i + 1).padStart(4, '0'),
    name: Math.floor(i / 4) + 1 + ' 号线' + names[i % 4],
    status: i % 3 === 0 ? 0 : 1,
    is_testing: i === 22 ? 1 : 0,
    last_test_time: i === 23 ? null : new Date(Date.now() - (24 - i) * 3600000).toISOString()
  })).reverse();
  return { items, nextId: items.length + 1 };
}

const positive = value => /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));

function list(req, items) {
  const query = new URL(req.url, 'http://localhost').searchParams;
  const page = query.get('page') ?? '1';
  const size = query.get('per_page') ?? '10';
  const status = query.get('status');
  if (!positive(page) || !positive(size) || Number(size) > 100) return fail(400, '分页参数无效', 400003);
  if (![null, '0', '1'].includes(status)) return fail(400, '设备状态无效', 400002);
  const keyword = (query.get('keyword') ?? '').trim().toLowerCase();
  const matches = items.filter(item => !item.deleted && (status === null || item.status === Number(status)) && [item.code, item.name].some(value => value.toLowerCase().includes(keyword)));
  const start = (Number(page) - 1) * Number(size);
  return { status: 200, body: { page: Number(page), per_page: Number(size), record_count: matches.length, page_count: Math.ceil(matches.length / Number(size)), items: matches.slice(start, start + Number(size)) } };
}

async function handle({ req, params, state }) {
  if (!req.headers.authorization?.startsWith('Bearer ') || ![...state.sessions.values()].some(session => session.accessToken === token(req) && session.expiresAt > Date.now())) return fail(401, '请先登录', 100403);
  const store = (state.equipment ??= seed());
  const { items } = store;
  if (req.method === 'GET') return list(req, items);
  let values;
  if (req.method !== 'DELETE') {
    let body;
    try {
      req.setEncoding('utf8');
      body = await readJson(req);
    } catch (error) {
      if (error instanceof SyntaxError) return fail(400, 'JSON 语法错误', 400006);
      if (error.message === '请求体必须为 JSON 对象') return fail(400, error.message, 400002);
      if (error.message === '请求体过大') return fail(400, error.message, 400004);
      throw error;
    }
    if (Object.keys(body).some(key => !['code', 'name', 'status'].includes(key))) return fail(400, '包含不可写字段', 400004);
    const { code, name, status } = body;
    if ([code, name, status].includes(undefined)) return fail(400, '请填写完整设备信息', 400001);
    if (typeof code !== 'string' || typeof name !== 'string' || !Number.isInteger(status)) return fail(400, '字段类型错误', 400002);
    values = { code: code.trim(), name: name.trim(), status };
    if (!values.code || !values.name) return fail(400, '编号和名称不能为空', 400001);
    if ([...values.code].length > 64 || [...values.name].length > 100) return fail(400, '设备编号或名称过长', 400005);
    if (![0, 1].includes(status)) return fail(400, '设备状态无效', 400002);
  }
  let current;
  if (req.method !== 'POST') {
    if (!positive(params.id)) return fail(400, '设备 ID 无效', 400004);
    current = items.find(item => !item.deleted && item.id === Number(params.id));
    if (!current) return fail(404, '设备不存在', 100001);
    if (current.is_testing) return fail(409, '检测中，暂时无法修改或删除', 100003);
    if (req.method === 'DELETE') {
      current.deleted = true;
      return { status: 204 };
    }
  }
  if (items.some(item => item !== current && item.code.toLowerCase() === values.code.toLowerCase())) return fail(409, '设备编号已存在', 100002);
  if (current) {
    Object.assign(current, values);
    return { status: 204 };
  }
  const identity = { id: store.nextId++, uuid: randomUUID() };
  items.unshift({ ...identity, ...values, is_testing: 0, last_test_time: null });
  return { status: 200, body: identity };
}

export const equipmentRoutes = [
  { operationId: 'listEquipment', method: 'GET', path: '/equipment', handler: handle },
  { operationId: 'createEquipment', method: 'POST', path: '/equipment', handler: handle },
  { operationId: 'updateEquipment', method: 'PUT', path: '/equipment/{id}', handler: handle },
  { operationId: 'deleteEquipment', method: 'DELETE', path: '/equipment/{id}', handler: handle }
];
