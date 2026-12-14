import { createAction, createActionAsync } from 'redux-act-reducer';
import { getEquipmentListApi, createEquipmentApi, updateEquipmentApi, deleteEquipmentApi } from './api';

export const GET_EQUIPMENT_LIST = 'EQUIPMENT_GET_EQUIPMENT_LIST';
export const CLEAR_EQUIPMENT_LIST = 'EQUIPMENT_CLEAR_EQUIPMENT_LIST';
export const clearEquipmentList = createAction(CLEAR_EQUIPMENT_LIST);
export const CREATE_EQUIPMENT = 'EQUIPMENT_CREATE_EQUIPMENT';
export const UPDATE_EQUIPMENT = 'EQUIPMENT_UPDATE_EQUIPMENT';
export const DELETE_EQUIPMENT = 'EQUIPMENT_DELETE_EQUIPMENT';
export const createEquipment = createActionAsync(CREATE_EQUIPMENT, createEquipmentApi);
export const updateEquipment = createActionAsync(UPDATE_EQUIPMENT, updateEquipmentApi);
export const deleteEquipment = createActionAsync(DELETE_EQUIPMENT, deleteEquipmentApi);

let sequence = 0;
export const getEquipmentList = qs => async (dispatch, getState) => {
  const base = { type: GET_EQUIPMENT_LIST, requestId: ++sequence };
  const request = dispatch({ ...base, subType: 'REQUEST' });
  try {
    const res = await getEquipmentListApi(qs, dispatch, getState);
    const success = dispatch({ ...base, subType: 'SUCCESS', res });
    return { request, success };
  } catch (err) {
    const failure = dispatch({ ...base, subType: 'FAILURE', err });
    return Promise.reject({ request, failure });
  }
};
