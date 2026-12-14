import { produce } from 'immer';
import { createReducer } from 'redux-act-reducer';
import { getErrorMessage } from '@/utils/error';
import { GET_ARTICLE_LIST, GET_ARTICLE_DETAIL, CREATE_ARTICLE, UPDATE_ARTICLE, DELETE_ARTICLE, CLEAR_ERROR, CLEAR_ARTICLE_LIST, RESET_SUBMIT, INIT_DATA } from './actions';

const initialState = {
  requestId: null,
  items: [],
  page: 1,
  per_page: 10,
  page_count: 1,
  record_count: 0,
  isFetching: false,
  listFailed: false,
  currentArticle: null,
  detailFetching: false,
  detailFailed: false,
  submitting: false,
  editSuccess: false,
  deleting: false,
  error: ''
};

const reducer = createReducer(
  {
    [CLEAR_ERROR](state) {
      return produce(state, draft => {
        draft.error = '';
      });
    },
    [RESET_SUBMIT](state) {
      return produce(state, draft => {
        draft.editSuccess = false;
      });
    },
    [CLEAR_ARTICLE_LIST](state) {
      return produce(state, draft => {
        draft.requestId = null;
        draft.items = [];
        draft.page = 1;
        draft.per_page = 10;
        draft.page_count = 1;
        draft.record_count = 0;
        draft.isFetching = false;
        draft.listFailed = false;
      });
    },
    [INIT_DATA]() {
      return initialState;
    },
    [GET_ARTICLE_LIST](state, action) {
      return {
        REQUEST() {
          return produce(state, draft => {
            draft.requestId = action.requestId;
            draft.isFetching = true;
            draft.listFailed = false;
            draft.error = '';
          });
        },
        SUCCESS() {
          if (state.requestId !== action.requestId) return state;
          return produce(state, draft => {
            const data = action.res.body;
            draft.requestId = null;
            draft.isFetching = false;
            draft.listFailed = false;
            draft.items = data.items;
            draft.page = data.page;
            draft.per_page = data.per_page;
            draft.record_count = data.record_count;
            draft.page_count = data.page_count;
          });
        },
        FAILURE() {
          if (state.requestId !== action.requestId) return state;
          return produce(state, draft => {
            draft.requestId = null;
            draft.isFetching = false;
            draft.listFailed = true;
            draft.error = getErrorMessage(action.err);
          });
        }
      };
    },
    [GET_ARTICLE_DETAIL](state, action) {
      return {
        REQUEST() {
          return produce(state, draft => {
            draft.currentArticle = null;
            draft.detailFetching = true;
            draft.detailFailed = false;
            draft.error = '';
          });
        },
        SUCCESS() {
          return produce(state, draft => {
            const data = action.res.body;
            draft.currentArticle = { id: data.id, name: data.name, status: data.status };
            draft.detailFetching = false;
            draft.detailFailed = false;
          });
        },
        FAILURE() {
          return produce(state, draft => {
            draft.detailFetching = false;
            draft.detailFailed = true;
            draft.error = getErrorMessage(action.err);
          });
        }
      };
    },
    [CREATE_ARTICLE](state, action) {
      return {
        REQUEST() {
          return produce(state, draft => {
            draft.submitting = true;
            draft.editSuccess = false;
            draft.error = '';
          });
        },
        SUCCESS() {
          return produce(state, draft => {
            draft.submitting = false;
            draft.editSuccess = true;
          });
        },
        FAILURE() {
          return produce(state, draft => {
            draft.submitting = false;
            draft.editSuccess = false;
            draft.error = getErrorMessage(action.err);
          });
        }
      };
    },
    [UPDATE_ARTICLE](state, action) {
      return {
        REQUEST() {
          return produce(state, draft => {
            draft.submitting = true;
            draft.editSuccess = false;
            draft.error = '';
          });
        },
        SUCCESS() {
          return produce(state, draft => {
            draft.submitting = false;
            draft.editSuccess = true;
          });
        },
        FAILURE() {
          return produce(state, draft => {
            draft.submitting = false;
            draft.editSuccess = false;
            draft.error = getErrorMessage(action.err);
          });
        }
      };
    },
    [DELETE_ARTICLE](state, action) {
      return {
        REQUEST() {
          return produce(state, draft => {
            draft.deleting = true;
            draft.error = '';
          });
        },
        SUCCESS() {
          return produce(state, draft => {
            draft.deleting = false;
          });
        },
        FAILURE() {
          return produce(state, draft => {
            draft.deleting = false;
            draft.error = getErrorMessage(action.err);
          });
        }
      };
    }
  },
  initialState
);
export default reducer;
