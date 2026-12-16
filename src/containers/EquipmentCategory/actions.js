import { createAction, createActionAsync } from 'redux-act-reducer';
import { getEquipmentCategoryListApi, createEquipmentCategoryApi, updateEquipmentCategoryApi, deleteEquipmentCategoryApi } from './api';

const prefix = 'EQUIPMENT_CATEGORY';
export const GET_EQUIPMENT_CATEGORY_LIST = `${prefix}_GET_EQUIPMENT_CATEGORY_LIST`;
export const CREATE_EQUIPMENT_CATEGORY = `${prefix}_CREATE_EQUIPMENT_CATEGORY`;
export const UPDATE_EQUIPMENT_CATEGORY = `${prefix}_UPDATE_EQUIPMENT_CATEGORY`;
export const DELETE_EQUIPMENT_CATEGORY = `${prefix}_DELETE_EQUIPMENT_CATEGORY`;
export const INIT_DATA = `${prefix}_INIT_DATA`;

export const initData = createAction(INIT_DATA);
let sequence = 0;
export const getEquipmentCategoryList = () => async (dispatch, getState) => {
  const base = { type: GET_EQUIPMENT_CATEGORY_LIST, requestId: ++sequence };
  const request = { ...base, subType: 'REQUEST' };
  dispatch(request);
  let res;
  try {
    res = await getEquipmentCategoryListApi(dispatch, getState);
  } catch (err) {
    const failure = { ...base, subType: 'FAILURE', err };
    dispatch(failure);
    return Promise.reject({ request, failure });
  }
  const success = { ...base, subType: 'SUCCESS', res };
  dispatch(success);
  return { request, success };
};
export const createEquipmentCategory = createActionAsync(CREATE_EQUIPMENT_CATEGORY, createEquipmentCategoryApi);
export const updateEquipmentCategory = createActionAsync(UPDATE_EQUIPMENT_CATEGORY, updateEquipmentCategoryApi);
export const deleteEquipmentCategory = createActionAsync(DELETE_EQUIPMENT_CATEGORY, deleteEquipmentCategoryApi);
