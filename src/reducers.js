import { combineReducers } from 'redux';

import equipmentCategory from './containers/EquipmentCategory/reducer';
import auth from './containers/Auth/reducer';
import user from './containers/User/reducer';

const appReducer = combineReducers({
  equipmentCategory,
  auth,
  user
});

const rootReducer = (state, action) => {
  if (action.type === 'RESET_STATE') {
    state = undefined;
  }

  return appReducer(state, action);
};

export default rootReducer;
