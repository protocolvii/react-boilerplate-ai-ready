import { expect, it, vi } from 'vitest';
import reducer from '@/containers/Equipment/reducer';
import { GET_EQUIPMENT_LIST, clearEquipmentList } from '@/containers/Equipment/actions';

vi.mock('@/containers/Equipment/api', () => ({ getEquipmentListApi: vi.fn(), createEquipmentApi: vi.fn(), updateEquipmentApi: vi.fn(), deleteEquipmentApi: vi.fn() }));

it('ignores late results after another search or cleanup', () => {
  const action = (requestId, subType) => ({ type: GET_EQUIPMENT_LIST, requestId, subType, res: { body: { items: [requestId] } }, err: { errmsg: 'failed' } });
  const loading = reducer(reducer(undefined, action(1, 'REQUEST')), action(2, 'REQUEST'));
  const latest = reducer(loading, action(2, 'SUCCESS'));
  expect(latest.data.items).toEqual([2]);
  for (const stage of ['SUCCESS', 'FAILURE']) {
    expect(reducer(loading, action(1, stage))).toBe(loading);
    expect(reducer(latest, action(1, stage))).toBe(latest);
    const cleared = reducer(loading, clearEquipmentList());
    expect(reducer(cleared, action(2, stage))).toBe(cleared);
  }
});
