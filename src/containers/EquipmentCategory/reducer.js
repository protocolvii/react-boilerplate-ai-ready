import { createReducer } from 'redux-act-reducer';
import { getErrorMessage } from '@/utils/error';
import { GET_EQUIPMENT_CATEGORY_LIST, INIT_DATA } from './actions';

const initialState = { items: [], isFetching: false, error: '', requestId: null };
export default createReducer(
  {
    [INIT_DATA]() {
      return initialState;
    },
    [GET_EQUIPMENT_CATEGORY_LIST](state, action) {
      const current = state.requestId === action.requestId;
      return {
        REQUEST: () => ({ ...state, isFetching: true, error: '', requestId: action.requestId }),
        SUCCESS: () => (current ? { ...initialState, items: action.res.body } : state),
        FAILURE: () => (current ? { ...initialState, error: getErrorMessage(action.err) } : state)
      };
    }
  },
  initialState
);
