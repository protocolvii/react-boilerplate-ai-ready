import { createSelector } from 'reselect';

export const selectArticle = state => state.article;
export const selectError = createSelector(selectArticle, data => data.error);
export const selectIsFetching = createSelector(selectArticle, data => data.isFetching);
export const selectListFailed = createSelector(selectArticle, data => data.listFailed);
export const selectSubmitting = createSelector(selectArticle, data => data.submitting);
export const selectDeleting = createSelector(selectArticle, data => data.deleting);
export const selectEditSuccess = createSelector(selectArticle, data => data.editSuccess);
export const selectArticleList = createSelector(selectArticle, data => ({
  items: data.items,
  page: data.page,
  per_page: data.per_page,
  page_count: data.page_count,
  record_count: data.record_count,
  isFetching: data.isFetching,
  failed: data.listFailed
}));
export const selectCurrentArticle = createSelector(selectArticle, data => ({
  data: data.currentArticle,
  isFetching: data.detailFetching,
  failed: data.detailFailed
}));
