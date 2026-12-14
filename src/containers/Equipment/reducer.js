import { createReducer } from 'redux-act-reducer';
import { getErrorMessage } from '@/utils/error';
import { LIST, CLEAR } from './actions';

const initial = { loading: true, data: null, error: null, requestId: null };
export default createReducer(
  {
    [CLEAR]: () => initial,
    [LIST](state, action) {
      const current = state.requestId === action.requestId;
      return {
        REQUEST: () => ({ ...initial, requestId: action.requestId }),
        SUCCESS: () => (current ? { ...initial, loading: false, data: action.res.body } : state),
        FAILURE: () => (current ? { ...initial, loading: false, error: getErrorMessage(action.err) } : state)
      };
    }
  },
  initial
);
