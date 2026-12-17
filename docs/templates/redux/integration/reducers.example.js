// 仅合并到 src/reducers.js，保留原有 import、其他注册项、RESET_STATE 和 rootReducer 逻辑，不要整文件覆盖。
import article from './containers/Article/reducer';

const appReducer = combineReducers({
  auth,
  user,
  article
});
