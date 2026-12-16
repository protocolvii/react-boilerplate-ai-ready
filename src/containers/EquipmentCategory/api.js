import { request } from '@/utils/api';

export const getEquipmentCategoryListApi = (dispatch, getState) => request({ endpoint: '/equipment-category', method: 'GET' }, dispatch, getState);

export const createEquipmentCategoryApi = (values, dispatch, getState) =>
  request(
    {
      endpoint: '/equipment-category',
      method: 'POST',
      body: values
    },
    dispatch,
    getState
  );

export const updateEquipmentCategoryApi = (id, values, dispatch, getState) =>
  request(
    {
      endpoint: `/equipment-category/${encodeURIComponent(id)}`,
      method: 'PUT',
      body: values
    },
    dispatch,
    getState
  );

export const deleteEquipmentCategoryApi = (id, dispatch, getState) =>
  request(
    {
      endpoint: `/equipment-category/${encodeURIComponent(id)}`,
      method: 'DELETE'
    },
    dispatch,
    getState
  );
