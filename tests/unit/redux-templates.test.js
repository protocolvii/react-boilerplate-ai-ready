import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from '@/utils/api';
import * as basicApi from '../../docs/templates/redux/basic/api';
import * as basicActions from '../../docs/templates/redux/basic/actions';
import basicReducer from '../../docs/templates/redux/basic/reducer';
import * as basicSelectors from '../../docs/templates/redux/basic/selectors';
import * as guardedApi from '../../docs/templates/redux/requestId/api';
import * as guardedActions from '../../docs/templates/redux/requestId/actions';
import guardedReducer from '../../docs/templates/redux/requestId/reducer';
import * as guardedSelectors from '../../docs/templates/redux/requestId/selectors';
import { article, createArticleStore, deferRequest, error, list, noContent } from './fixtures/redux-templates';

vi.mock('@/utils/api', () => ({ request: vi.fn() }));

const emptyList = { items: [], page: 1, per_page: 10, page_count: 1, record_count: 0, isFetching: false, listFailed: false };

describe.each([
  ['basic', basicApi, basicActions, basicReducer, basicSelectors],
  ['requestId', guardedApi, guardedActions, guardedReducer, guardedSelectors]
])('%s 模板', (name, api, actions, reducer, selectors) => {
  let store;
  const state = () => store.getState().article;
  const read = selector => selector(store.getState());
  const dispatch = action => store.dispatch(action);
  const initialList = name === 'basic' ? emptyList : { ...emptyList, requestId: null };

  beforeEach(() => {
    store = createArticleStore(reducer);
  });

  it('初始化领域', () => {
    expect(state()).toEqual({ ...initialList, currentArticle: null, detailFetching: false, detailFailed: false, submitting: false, editSuccess: false, deleting: false, error: '' });
  });

  it('列表成功返回响应并稳定派生完整分页', async () => {
    const result = deferRequest(request);
    const pending = dispatch(actions.getArticleList({ page: 2, per_page: 5 }));
    expect(state()).toMatchObject({ isFetching: true, listFailed: false });
    expect(request.mock.calls[0][0]).toEqual({ endpoint: '/article', method: 'GET', qs: { page: 2, per_page: 5 } });
    result.resolve({ body: list });
    expect((await pending).success.res.body).toBe(list);
    const view = read(selectors.selectArticleList);
    expect(view).toEqual({ ...list, isFetching: false, failed: false });
    expect(read(selectors.selectArticleList)).toBe(view);
  });

  it('列表失败保留原始错误，消费通知后仍能重试', async () => {
    const result = deferRequest(request);
    const pending = dispatch(actions.getArticleList({}));
    result.reject(error);
    await expect(pending).rejects.toHaveProperty('failure.err', error);
    expect(read(selectors.selectError)).toBe(error.errmsg);
    dispatch(actions.clearError());
    expect(read(selectors.selectArticleList)).toMatchObject({ failed: true, isFetching: false });
    request.mockResolvedValueOnce({ body: list });
    const retry = dispatch(actions.getArticleList({}));
    expect(state()).toMatchObject({ isFetching: true, listFailed: false });
    await retry;
  });

  it('分页使用默认值，去空白并保留零和布尔假值', async () => {
    request.mockResolvedValueOnce({ body: list }).mockResolvedValueOnce({ body: list });
    await api.getArticleListApi({ name: '  ', status: 0, is_enabled: false }, dispatch, store.getState);
    await api.getArticleListApi({ name: ' 文章 ' }, dispatch, store.getState);
    expect(request.mock.calls.map(([options]) => options.qs)).toStrictEqual([
      { page: 1, per_page: 10, status: 0, is_enabled: false },
      { page: 1, per_page: 10, name: '文章' }
    ]);
  });

  it('详情、更新与删除编码路径中的 ID', async () => {
    const id = 'a/b ?';
    const endpoint = '/article/a%2Fb%20%3F';
    request.mockResolvedValueOnce({ body: article }).mockResolvedValueOnce(noContent).mockResolvedValueOnce(noContent);
    await dispatch(actions.getArticleDetail(id));
    await dispatch(actions.updateArticle(id, article));
    await dispatch(actions.deleteArticle(id));
    expect(request.mock.calls.map(([options]) => options)).toEqual([
      { endpoint, method: 'GET' },
      { endpoint, method: 'PUT', body: article },
      { endpoint, method: 'DELETE' }
    ]);
  });

  it('详情回填，切换时清旧值，失败不结束列表请求', async () => {
    request.mockResolvedValueOnce({ body: article });
    await dispatch(actions.getArticleDetail(article.id));
    expect(read(selectors.selectCurrentArticle)).toEqual({ data: article, isFetching: false, failed: false });
    const page = deferRequest(request);
    const loading = dispatch(actions.getArticleList({}));
    const result = deferRequest(request);
    const pending = dispatch(actions.getArticleDetail(12));
    expect(read(selectors.selectCurrentArticle)).toEqual({ data: null, isFetching: true, failed: false });
    result.reject(error);
    await expect(pending).rejects.toHaveProperty('failure.err', error);
    expect(read(selectors.selectCurrentArticle)).toEqual({ data: null, isFetching: false, failed: true });
    expect(state()).toMatchObject({ isFetching: true, listFailed: false, error: error.errmsg });
    page.resolve({ body: list });
    await loading;
  });

  it.each([
    ['新增', () => actions.createArticle(article), { body: { id: article.id } }],
    ['更新', () => actions.updateArticle(article.id, article), noContent]
  ])('%s 管理提交状态和成功标记', async (_, submit, response) => {
    const result = deferRequest(request);
    const pending = dispatch(submit());
    expect(read(selectors.selectSubmitting)).toBe(true);
    result.resolve(response);
    expect((await pending).success.res).toBe(response);
    expect(state()).toMatchObject({ submitting: false, editSuccess: true });
    request.mockRejectedValueOnce(error);
    const failed = dispatch(submit());
    expect(state()).toMatchObject({ submitting: true, editSuccess: false });
    await expect(failed).rejects.toHaveProperty('failure.err', error);
    expect(state()).toMatchObject({ submitting: false, editSuccess: false, error: error.errmsg });
  });

  it('删除独立于提交，支持 204 和失败恢复', async () => {
    const save = deferRequest(request);
    const saving = dispatch(actions.createArticle(article));
    const result = deferRequest(request);
    const pending = dispatch(actions.deleteArticle(article.id));
    expect(read(selectors.selectDeleting)).toBe(true);
    result.resolve(noContent);
    expect((await pending).success.res.status).toBe(204);
    expect(state()).toMatchObject({ deleting: false, submitting: true });
    request.mockRejectedValueOnce(error);
    const failed = dispatch(actions.deleteArticle(article.id));
    expect(read(selectors.selectDeleting)).toBe(true);
    await expect(failed).rejects.toHaveProperty('failure.err', error);
    expect(state()).toMatchObject({ deleting: false, submitting: true, error: error.errmsg });
    save.resolve({ body: article });
    await saving;
  });

  it.each([
    ['clearError', { error: '' }],
    ['resetSubmit', { editSuccess: false }],
    ['clearArticleList', initialList],
    ['initData', null]
  ])('%s 只清理约定范围', async (operation, patch) => {
    const initial = state();
    request.mockResolvedValueOnce({ body: list }).mockResolvedValueOnce({ body: article }).mockResolvedValueOnce(noContent);
    await dispatch(actions.getArticleList({}));
    await dispatch(actions.getArticleDetail(article.id));
    await dispatch(actions.updateArticle(article.id, article));
    const deletion = deferRequest(request);
    const deleting = dispatch(actions.deleteArticle(article.id));
    request.mockRejectedValueOnce(error);
    await expect(dispatch(actions.getArticleList({}))).rejects.toHaveProperty('failure.err', error);
    const before = state();
    expect(before).toMatchObject({ ...list, currentArticle: article, editSuccess: true, error: error.errmsg, listFailed: true, deleting: true });
    dispatch(actions[operation]());
    expect(state()).toEqual(patch ? { ...before, ...patch } : initial);
    deletion.resolve(noContent);
    await deleting;
  });
});

describe('requestId 列表请求归属', () => {
  let store;
  beforeEach(() => {
    store = createArticleStore(guardedReducer);
  });

  function start(name) {
    const result = deferRequest(request);
    const pending = store.dispatch(guardedActions.getArticleList({ name }));
    return async failed => {
      if (failed) {
        result.reject(error);
        await expect(pending).rejects.toHaveProperty('failure.err', error);
      } else {
        result.resolve({ body: { ...list, items: [{ ...article, name }] } });
        await pending;
      }
    };
  }

  it.each([
    ['B 成功后 A 成功', false, false],
    ['B 成功后 A 失败', false, true],
    ['B 失败后 A 成功', true, false]
  ])('%s，保留 B 的结果', async (_, failB, failA) => {
    const finishA = start('A');
    const finishB = start('B');
    await finishB(failB);
    const current = store.getState();
    expect(current.article).toMatchObject({ isFetching: false, listFailed: failB, requestId: null, error: failB ? error.errmsg : '', items: failB ? [] : [{ ...article, name: 'B' }] });
    await finishA(failA);
    expect(store.getState()).toBe(current);
  });

  it.each([true, false])('A 先结束时保留 B 的等待状态（A 失败为 %s）', async failed => {
    const finishA = start('A');
    const finishB = start('B');
    const current = store.getState();
    expect(current.article.isFetching).toBe(true);
    await finishA(failed);
    expect(store.getState()).toBe(current);
    await finishB(false);
    expect(store.getState().article).toMatchObject({ isFetching: false, items: [{ name: 'B' }] });
  });

  describe.each([
    ['clearArticleList', guardedActions.clearArticleList],
    ['initData', guardedActions.initData]
  ])('%s', (_, clear) => {
    it.each([true, false])('忽略清理后的响应（失败为 %s）', async failed => {
      const finishA = start('A');
      store.dispatch(clear());
      const current = store.getState();
      expect(current.article).toMatchObject({ ...emptyList, requestId: null, error: '' });
      await finishA(failed);
      expect(store.getState()).toBe(current);
    });
  });
});
