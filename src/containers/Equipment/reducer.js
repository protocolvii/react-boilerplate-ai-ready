import { createReducer } from 'redux-act-reducer';
import { getErrorMessage } from '@/utils/error';
import { GET_EQUIPMENT_LIST, CLEAR_EQUIPMENT_LIST } from './actions';

const initial = { loading: true, data: null, error: null, requestId: null };
export default createReducer(
  {
    [CLEAR_EQUIPMENT_LIST]: () => initial,
    [GET_EQUIPMENT_LIST](state, action) {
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
