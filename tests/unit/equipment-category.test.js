import { expect, it, vi } from 'vitest';
import { parentOptions, selectEquipmentCategoryList } from '../../src/containers/EquipmentCategory/selectors';
import reducer from '../../src/containers/EquipmentCategory/reducer';
import { GET_EQUIPMENT_CATEGORY_LIST, initData } from '../../src/containers/EquipmentCategory/actions';
vi.mock('@/utils/api', () => ({ request: vi.fn() }));

it('从乱序父子记录生成路径并排除编辑节点的整个子树', () => {
  const items = [
    { id: 2, parent_id: 1, name: 'A' },
    { id: 3, parent_id: 2, name: 'B' },
    { id: 1, parent_id: 0, name: 'C' },
    { id: 4, parent_id: 0, name: 'D' }
  ];
  const rows = selectEquipmentCategoryList({ equipmentCategory: { items } });
  expect(rows.map(row => row.path)).toEqual(['C', 'C / A', 'C / A / B', 'D']);
  expect(parentOptions(rows, 1).map(row => row.id)).toEqual([4]);
});
it('旧查询成功、失败和卸载后的回包均被忽略', () => {
  const action = (requestId, subType) => ({ type: GET_EQUIPMENT_CATEGORY_LIST, requestId, subType, res: { body: [requestId] }, err: { errmsg: '失败' } });
  let state = reducer(undefined, action(1, 'REQUEST'));
  state = reducer(state, action(2, 'REQUEST'));
  expect(reducer(state, action(1, 'FAILURE'))).toBe(state);
  state = reducer(state, action(2, 'SUCCESS'));
  expect(state.items).toEqual([2]);
  expect(reducer(state, action(1, 'SUCCESS'))).toBe(state);
  state = reducer(state, initData());
  expect(reducer(state, action(2, 'SUCCESS'))).toBe(state);
});
