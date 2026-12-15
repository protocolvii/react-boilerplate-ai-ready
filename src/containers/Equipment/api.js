import { request } from '@/utils/api';

export const getEquipmentListApi = (qs, dispatch, getState) =>
  request(
    {
      endpoint: '/equipment',
      method: 'GET',
      qs
    },
    dispatch,
    getState
  );

export const createEquipmentApi = (body, dispatch, getState) =>
  request(
    {
      endpoint: '/equipment',
      method: 'POST',
      body
    },
    dispatch,
    getState
  );

export const updateEquipmentApi = (id, body, dispatch, getState) =>
  request(
    {
      endpoint: `/equipment/${id}`,
      method: 'PUT',
      body
    },
    dispatch,
    getState
  );

export const deleteEquipmentApi = (id, dispatch, getState) =>
  request(
    {
      endpoint: `/equipment/${id}`,
      method: 'DELETE'
    },
    dispatch,
    getState
  );
