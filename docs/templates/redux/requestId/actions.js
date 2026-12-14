import { createAction, createActionAsync } from 'redux-act-reducer';
import { getArticleListApi, getArticleDetailApi, createArticleApi, updateArticleApi, deleteArticleApi } from './api';

const prefix = 'ARTICLE';
export const GET_ARTICLE_LIST = `${prefix}_GET_ARTICLE_LIST`;
export const GET_ARTICLE_DETAIL = `${prefix}_GET_ARTICLE_DETAIL`;
export const CREATE_ARTICLE = `${prefix}_CREATE_ARTICLE`;
export const UPDATE_ARTICLE = `${prefix}_UPDATE_ARTICLE`;
export const DELETE_ARTICLE = `${prefix}_DELETE_ARTICLE`;
export const CLEAR_ERROR = `${prefix}_CLEAR_ERROR`;
export const CLEAR_ARTICLE_LIST = `${prefix}_CLEAR_ARTICLE_LIST`;
export const RESET_SUBMIT = `${prefix}_RESET_SUBMIT`;
export const INIT_DATA = `${prefix}_INIT_DATA`;

export const clearError = createAction(CLEAR_ERROR);
export const clearArticleList = createAction(CLEAR_ARTICLE_LIST);
export const resetSubmit = createAction(RESET_SUBMIT);
export const initData = createAction(INIT_DATA);
let sequence = 0;
export const getArticleList = options => async (dispatch, getState) => {
  const base = { type: GET_ARTICLE_LIST, requestId: ++sequence };
  const request = { ...base, subType: 'REQUEST' };
  dispatch(request);
  let res;
  try {
    res = await getArticleListApi(options, dispatch, getState);
  } catch (err) {
    const failure = { ...base, subType: 'FAILURE', err };
    dispatch(failure);
    return Promise.reject({ request, failure });
  }
  const success = { ...base, subType: 'SUCCESS', res };
  dispatch(success);
  return { request, success };
};
export const getArticleDetail = createActionAsync(GET_ARTICLE_DETAIL, getArticleDetailApi);
export const createArticle = createActionAsync(CREATE_ARTICLE, createArticleApi);
export const updateArticle = createActionAsync(UPDATE_ARTICLE, updateArticleApi);
export const deleteArticle = createActionAsync(DELETE_ARTICLE, deleteArticleApi);
