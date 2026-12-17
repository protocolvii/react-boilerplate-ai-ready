import { applyMiddleware, combineReducers, createStore } from 'redux';
import { thunk } from 'redux-thunk';

export const createArticleStore = article => createStore(combineReducers({ article }), applyMiddleware(thunk));

export function deferRequest(request) {
  const result = Promise.withResolvers();
  request.mockReturnValueOnce(result.promise);
  return result;
}

export const article = { id: 11, name: '文章', status: 0 };
export const list = { items: [article], page: 2, per_page: 5, page_count: 3, record_count: 11 };
export const error = { errmsg: '业务失败', message: '请求异常' };
export const noContent = { status: 204 };
