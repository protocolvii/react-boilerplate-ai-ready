import { randomUUID } from 'node:crypto';
import { isAuthenticated } from './auth.mjs';
import { fail, readJson } from './helpers.mjs';

const seed = () =>
  [
    ['动力设备', 0],
    ['电动机', 1],
    ['空压机', 1],
    ['检测设备', 0],
    ['温度传感器', 4],
    ['压力传感器', 4],
    ['输送设备', 0]
  ].map(([name, parent_id], index) => ({ id: index + 1, uuid: randomUUID(), name, parent_id }));
const sortByName = (a, b) => a.name.localeCompare(b.name, 'zh-CN') || a.id - b.id;
const invalid = () => fail(400, '参数无效', 400002);
const rangeError = () => fail(400, '编号越界', 400003);

async function handler({ req, params, state }) {
  if (!req.headers.authorization?.startsWith('Bearer ') || !isAuthenticated(req, state.sessions)) return fail(401, '请先登录', 100403);
  const records = (state.equipmentCategories ??= seed());
  const id = Number(params.id);
  if (params.id !== undefined) {
    if (!/^-?\d+$/.test(params.id)) return invalid();
    if (!Number.isSafeInteger(id) || id < 1) return rangeError();
  }
  let name, parentId;
  if (req.method === 'POST' || req.method === 'PUT') {
    let body;
    try {
      body = await readJson(req);
    } catch (error) {
      return error instanceof SyntaxError ? fail(400, 'JSON 解析失败', 400006) : invalid();
    }
    parentId = body.parent_id;
    if (body.name == null || parentId == null) return fail(400, '请填写分类名称和上级分类', 400001);
    if (typeof body.name !== 'string' || !Number.isInteger(parentId) || Object.keys(body).length !== 2) return invalid();
    if (parentId < 0 || !Number.isSafeInteger(parentId)) return rangeError();
    name = body.name.trim();
    if (!name) return fail(400, '请输入分类名称', 400001);
    if ([...name].length > 200) return fail(400, '分类名称不能超过 200 个字符', 400005);
  }
  // 请求体读取完毕后再取当前目录，校验与写入之间没有异步间隙。
  const active = records.filter(item => !item.deleted);
  if (req.method === 'GET') return { status: 200, body: active.sort(sortByName) };
  const byId = new Map(active.map(item => [item.id, item]));
  const target = byId.get(id);
  if (params.id !== undefined && !target) return fail(404, '设备分类不存在', 100001);
  if (req.method === 'DELETE') {
    if (active.some(item => item.parent_id === id)) return fail(409, '存在子分类，不能删除', 100005);
    target.deleted = true;
    return { status: 204 };
  }
  if (parentId && !byId.has(parentId)) return fail(404, '上级分类不存在', 100002);
  for (let current = parentId; current; current = byId.get(current).parent_id) {
    if (current === id) return fail(409, '上级不能是自身或后代', 100004);
  }
  if (active.some(item => item.id !== id && item.parent_id === parentId && item.name.toLowerCase() === name.toLowerCase())) return fail(409, '同一上级下分类名称重复', 100003);
  const values = { name, parent_id: parentId };
  if (target) {
    Object.assign(target, values);
    return { status: 204 };
  }
  const identity = { id: records.length + 1, uuid: randomUUID() };
  records.push({ ...identity, ...values });
  return { status: 200, body: identity };
}
const path = '/equipment-category';
export const equipmentCategoryRoutes = [
  { operationId: 'listEquipmentCategories', method: 'GET', path, handler },
  { operationId: 'createEquipmentCategory', method: 'POST', path, handler },
  { operationId: 'updateEquipmentCategory', method: 'PUT', path: path + '/{id}', handler },
  { operationId: 'deleteEquipmentCategory', method: 'DELETE', path: path + '/{id}', handler }
];
