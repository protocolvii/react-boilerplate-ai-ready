import { request } from '@/utils/api';

export const getArticleListApi = (options, dispatch, getState) => {
  const qs = {
    page: options.page ?? 1,
    per_page: options.per_page ?? 10
  };
  if (options.name?.trim()) qs.name = options.name.trim();
  if (options.status !== undefined && options.status !== null && options.status !== '') {
    qs.status = options.status;
  }
  if (options.is_enabled !== undefined && options.is_enabled !== null && options.is_enabled !== '') {
    qs.is_enabled = options.is_enabled;
  }
  return request(
    {
      endpoint: '/article',
      method: 'GET',
      qs
    },
    dispatch,
    getState
  );
};

export const getArticleDetailApi = (id, dispatch, getState) =>
  request(
    {
      endpoint: `/article/${encodeURIComponent(id)}`,
      method: 'GET'
    },
    dispatch,
    getState
  );

export const createArticleApi = (values, dispatch, getState) =>
  request(
    {
      endpoint: '/article',
      method: 'POST',
      body: values
    },
    dispatch,
    getState
  );

export const updateArticleApi = (id, values, dispatch, getState) =>
  request(
    {
      endpoint: `/article/${encodeURIComponent(id)}`,
      method: 'PUT',
      body: values
    },
    dispatch,
    getState
  );

export const deleteArticleApi = (id, dispatch, getState) =>
  request(
    {
      endpoint: `/article/${encodeURIComponent(id)}`,
      method: 'DELETE'
    },
    dispatch,
    getState
  );
