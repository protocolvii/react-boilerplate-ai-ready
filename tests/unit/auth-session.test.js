import { afterEach, expect, it, vi } from 'vitest';
import { createStore, applyMiddleware } from 'redux';
import { thunk } from 'redux-thunk';
import reducer from '@/reducers';
import { saveAuth, logout } from '@/containers/Auth/actions';
import { getToken } from '@/utils/auth';
import cache from '@/utils/cache';
import { navigateReplace } from '@/utils/navigation';

vi.mock('@/utils/navigation', () => ({ navigateReplace: vi.fn() }));
vi.mock('@/utils/cache', () => ({ default: { clear: vi.fn(), set: vi.fn() } }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  localStorage.clear();
});
function setup(expiresIn = 1) {
  const store = createStore(reducer, applyMiddleware(thunk));
  store.dispatch(saveAuth({ tokenId: 'sid', accessToken: 'access', refreshToken: 'refresh', receivedAt: new Date(Date.now() - 10000), expiresIn }));
  const send = vi.fn();
  vi.stubGlobal('fetch', send);
  return { ...store, send, read: () => getToken(store.dispatch, store.getState) };
}
const rotated = () => Response.json({ id: 'sid', access_token: 'new-access', refresh_token: 'new-refresh', expires_in: 7200 });
it('合并并发刷新，使用原会话标识，替换缓存和 Redux 中的两枚令牌', async () => {
  const { send, read, getState } = setup();
  send.mockResolvedValueOnce(rotated());
  await expect(Promise.all([read(), read()])).resolves.toEqual(['new-access', 'new-access']);
  expect(await read()).toBe('new-access');
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith(expect.stringMatching(/\/authorizations\/sid$/), expect.objectContaining({ method: 'PUT', headers: { Authorization: 'Bearer refresh' } }));
  const session = { tokenId: 'sid', accessToken: 'new-access', refreshToken: 'new-refresh' };
  expect(getState().auth).toMatchObject(session);
  expect(cache.set).toHaveBeenCalledWith('auth', expect.objectContaining(session));
});
it.each([
  [401, 100403],
  [403, 100404],
  [503, 400013]
])('刷新返回 %i 时仅 401 清理会话，其他错误后允许重试', async (status, errcode) => {
  const { send, read, getState } = setup();
  send.mockResolvedValueOnce(Response.json({ errcode, errmsg: '失败' }, { status }));
  await expect(read()).rejects.toMatchObject({ status, errcode });
  if (status === 401) {
    expect(cache.clear).toHaveBeenCalledOnce();
    expect(navigateReplace).toHaveBeenCalledWith('/login');
    expect(getState().auth.accessToken).toBeUndefined();
  } else {
    expect(cache.clear).not.toHaveBeenCalled();
    expect(navigateReplace).not.toHaveBeenCalled();
    expect(getState().auth.accessToken).toBe('access');
    send.mockResolvedValueOnce(rotated());
    expect(await read()).toBe('new-access');
  }
});
it('注销使用当前访问令牌，撤销失败后保留会话，204 后清理', async () => {
  const { dispatch, send, getState } = setup(7200);
  send.mockResolvedValueOnce(Response.json({ errcode: 400013, errmsg: '服务暂不可用' }, { status: 503 }));
  await expect(dispatch(logout())).rejects.toMatchObject({ failure: { err: { status: 503 } } });
  expect(getState().auth.accessToken).toBe('access');
  expect(navigateReplace).not.toHaveBeenCalled();
  send.mockResolvedValueOnce(new Response(null, { status: 204 }));
  await dispatch(logout());
  expect(send).toHaveBeenCalledWith(expect.stringMatching(/\/authorizations\/sid$/), expect.objectContaining({ method: 'DELETE', headers: expect.objectContaining({ Authorization: 'Bearer access' }) }));
  expect(getState().auth.accessToken).toBeUndefined();
});
