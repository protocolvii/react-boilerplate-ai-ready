import { createAction, createActionAsync } from 'redux-act-reducer';
import { listEquipmentApi, createEquipmentApi, updateEquipmentApi, deleteEquipmentApi } from './api';

export const LIST = 'EQUIPMENT_LIST';
export const CLEAR = 'EQUIPMENT_CLEAR';
export const clearEquipment = createAction(CLEAR);
export const createEquipment = createActionAsync('EQUIPMENT_CREATE', createEquipmentApi);
export const updateEquipment = createActionAsync('EQUIPMENT_UPDATE', updateEquipmentApi);
export const deleteEquipment = createActionAsync('EQUIPMENT_DELETE', deleteEquipmentApi);

let sequence = 0;
export const listEquipment = qs => async (dispatch, getState) => {
  const base = { type: LIST, requestId: ++sequence };
  const request = dispatch({ ...base, subType: 'REQUEST' });
  try {
    const res = await listEquipmentApi(qs, dispatch, getState);
    const success = dispatch({ ...base, subType: 'SUCCESS', res });
    return { request, success };
  } catch (err) {
    const failure = dispatch({ ...base, subType: 'FAILURE', err });
    return Promise.reject({ request, failure });
  }
};
