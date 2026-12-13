import { describe, expect, it, vi } from 'vitest';
import hrequest from 'hahoorequest/lib/whatwg-fetch';
import { request } from '@/utils/api';
import { invalidateSession } from '@/utils/auth';

vi.mock('hahoorequest/lib/whatwg-fetch', () => ({ default: vi.fn() }));
vi.mock('@/utils/auth', () => ({
  getToken: vi.fn().mockResolvedValue('token'),
  invalidateSession: vi.fn().mockResolvedValue(undefined)
}));

describe('请求处理', () => {
  const options = { endpoint: '/items/1' };

  it('200 时原样返回带业务数据的响应', async () => {
    const res = { status: 200, body: { errcode: 0, errmsg: 'ok', data: { id: 1 } } };
    hrequest.mockResolvedValueOnce(res);
    await expect(request(options)).resolves.toBe(res);
  });

  it('204 时原样返回响应并保留空响应体', async () => {
    const res = { status: 204, body: null };
    hrequest.mockResolvedValueOnce(res);
    await expect(request({ ...options, method: 'DELETE' })).resolves.toBe(res);
    expect(res.body).toBeNull();
  });

  it('登出这类不鉴权的 DELETE 收到 204 时同样正常返回', async () => {
    const res = { status: 204, body: null };
    hrequest.mockResolvedValueOnce(res);
    await expect(request({ endpoint: '/authorizations/abc', method: 'DELETE', needAuth: false })).resolves.toBe(res);
  });

  it.each([null, undefined])('200 时允许响应体为 %s', async body => {
    const res = { status: 200, body };
    hrequest.mockResolvedValueOnce(res);
    await expect(request(options)).resolves.toBe(res);
    expect(res.body).toBe(body);
  });

  it('400 时保留业务错误码和错误信息', async () => {
    hrequest.mockRejectedValueOnce({ status: 400, errcode: 100400, errmsg: '参数错误' });
    await expect(request(options)).rejects.toMatchObject({ errcode: 100400, errmsg: '参数错误' });
  });

  it.each([100403, 100404])('401 且错误码为 %i 时清理会话', async errcode => {
    const dispatch = vi.fn();
    const getState = vi.fn();
    hrequest.mockRejectedValueOnce({ status: 401, errcode, errmsg: '会话失效' });
    await expect(request(options, dispatch, getState)).rejects.toMatchObject({ errcode });
    expect(invalidateSession).toHaveBeenCalledWith(dispatch, getState, 'token');
  });

  it.each([
    { errcode: 1, errmsg: 'ok' },
    { errcode: 0, errmsg: '操作失败' }
  ])('200 时仍按业务错误码或错误信息拒绝请求 %o', async body => {
    hrequest.mockResolvedValueOnce({ status: 200, body });
    await expect(request(options)).rejects.toMatchObject(body);
  });
});
