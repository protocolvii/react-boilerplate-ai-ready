import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';
import { expect, it, vi } from 'vitest';
import { schema } from '@/containers/Equipment/schema';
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

it('validates trimmed equipment fields by Unicode code point', () => {
  const { EquipmentCode, EquipmentName } = load(readFileSync('contracts/openapi.yaml', 'utf8')).components.schemas;
  const values = { code: '😀'.repeat(EquipmentCode.maxLength), name: '名'.repeat(EquipmentName.maxLength - 1) + '😀', status: 1 };
  expect(schema.parse({ ...values, code: ' ' + values.code + ' ', name: ' ' + values.name + ' ' })).toEqual(values);
  for (const key of ['code', 'name']) {
    for (const value of ['   ', values[key] + 'a']) {
      const result = schema.safeParse({ ...values, [key]: value });
      expect(result.success).toBe(false);
      expect(result.error.issues[0].path).toEqual([key]);
    }
  }
});
