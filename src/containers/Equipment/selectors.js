import { createSelector } from 'reselect';

export const selectEquipment = state => state.equipment;
export const selectEquipmentList = createSelector(selectEquipment, ({ data, loading, error }) => ({
  items: data?.items ?? [],
  page: data?.page,
  per_page: data?.per_page,
  page_count: data?.page_count,
  record_count: data?.record_count,
  isFetching: loading,
  failed: error !== null,
  error
}));
