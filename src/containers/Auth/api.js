import { request } from '../../utils/api';
import { setAuthCache, invalidateSession, getToken } from '../../utils/auth';
import cache from '../../utils/cache';
import { selectTokenId, selectRefreshToken, selectToken } from './selectors';

const loginApi = async (username, password, dispatch, getState) => {
  const res = await request(
    {
      endpoint: '/authorizations',
      method: 'POST',
      body: { username, password },
      needAuth: false
    },
    dispatch,
    getState
  );
  res.body.receivedAt = new Date();
  await cache.clear();
  await setAuthCache(res.body);
  return res;
};

const refreshTokenApi = async (tokenId, refreshToken, dispatch, getState) => {
  const token = selectToken(getState());
  try {
    const res = await request(
      {
        endpoint: `/authorizations/${tokenId}`,
        method: 'PUT',
        headers: { Authorization: `Bearer ${refreshToken}` },
        needAuth: false
      },
      dispatch,
      getState
    );
    if (selectRefreshToken(getState()) !== refreshToken) throw new Error('会话已变更');
    res.body.receivedAt = new Date();
    await setAuthCache(res.body);
    return res;
  } catch (err) {
    if (err.status === 401) await invalidateSession(dispatch, getState, token);
    throw err;
  }
};

const logoutApi = async (dispatch, getState) => {
  const token = await getToken(dispatch, getState);
  const id = selectTokenId(getState());
  const res = await request(
    {
      endpoint: `/authorizations/${id}`,
      method: 'DELETE'
    },
    dispatch,
    getState
  );
  await invalidateSession(dispatch, getState, token);
  return res;
};

const changePasswordApi = async (oldPassword, newPassword, confirmPassword, dispatch, getState) => {
  const res = await request(
    {
      endpoint: '/user/password',
      method: 'PUT',
      body: {
        old_password: oldPassword,
        new_password: newPassword,
        confirm_password: confirmPassword
      }
    },
    dispatch,
    getState
  );
  await invalidateSession(dispatch, getState);
  return res;
};
export { loginApi, logoutApi, refreshTokenApi, changePasswordApi };
