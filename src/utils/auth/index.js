import { selectToken, selectExp, selectTokenId, selectRefreshToken, selectExpiresIn } from '../../containers/Auth/selectors';
import { saveAuth, refreshAuthToken, resetState } from '../../containers/Auth/actions';

import { responseError } from '../api';
import cache from '../cache';
import { navigateReplace } from '../navigation';

let invalidatingSession;
// 后端已拒绝会话时，不能只跳登录页而继续保留旧 token。
const invalidateSession = (dispatch, getState, rejectedToken) => {
  if (rejectedToken && rejectedToken !== selectToken(getState())) return Promise.resolve();
  if (!invalidatingSession) {
    invalidatingSession = (async () => {
      try {
        await cache.clear();
      } finally {
        try {
          localStorage.removeItem('accessToken');
        } catch {
          /* 不影响 Redux 清理。 */
        }
        dispatch(resetState());
        navigateReplace('/login');
      }
    })().finally(() => {
      invalidatingSession = undefined;
    });
  }
  return invalidatingSession;
};

const parseAuth = auth => ({
  tokenId: auth.id,
  accessToken: auth.access_token,
  expiresIn: auth.expires_in,
  refreshToken: auth.refresh_token,
  updatedAt: auth.updated_at,
  createdAt: auth.created_at,
  receivedAt: auth.receivedAt
});

const getAuthCache = async () => {
  try {
    const val = await cache.get('auth');
    return Promise.resolve(val);
  } catch (e) {
    return Promise.reject(responseError(e));
  }
};

const setAuthCache = async auth => {
  try {
    const pauth = parseAuth(auth);
    localStorage.setItem('accessToken', pauth.accessToken);
    await cache.set('auth', pauth);
    return Promise.resolve();
  } catch (e) {
    return Promise.reject(responseError(e));
  }
};

// 同一枚刷新令牌只能使用一次。所有并发调用等待同一轮换结果。
const pending = new Map();
const getToken = async (dispatch, getState) => {
  if (!selectToken(getState())) {
    const cached = await getAuthCache();
    if (!selectToken(getState())) {
      if (!cached?.accessToken) throw Object.assign(new Error('请先登录'), { status: 401 });
      dispatch(saveAuth(cached));
    }
  }
  const state = getState();
  const expires = selectExp(state);
  const margin = Math.min(1200000, selectExpiresIn(state) * 100);
  if (expires && expires.getTime() > Date.now() + margin) return selectToken(state);
  const id = selectTokenId(state);
  const refresh = selectRefreshToken(state);
  if (!id || !refresh) {
    await invalidateSession(dispatch, getState, selectToken(state));
    throw Object.assign(new Error('会话已失效'), { status: 401 });
  }
  if (!pending.has(refresh)) {
    const task = dispatch(refreshAuthToken(id, refresh))
      .then(action => action.success.res.body.access_token)
      .catch(error => {
        throw error.failure?.err ?? error;
      })
      .finally(() => pending.delete(refresh));
    pending.set(refresh, task);
  }
  return pending.get(refresh);
};
export { invalidateSession, getAuthCache, setAuthCache, getToken };
