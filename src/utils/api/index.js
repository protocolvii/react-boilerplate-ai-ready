import hahoorequest from 'hahoorequest/lib/whatwg-fetch';
import { getToken, invalidateSession } from '../auth';

import config from '../../config';

// Babel CommonJS 产物在不同的 Vite 转换路径下可能保留一层 default。
const hrequest = typeof hahoorequest === 'function' ? hahoorequest : hahoorequest.default;
const apiUrl = config.apiUrl;

const responseError = res => {
  let result = {
    status: 0,
    statusText: '',
    errcode: 1
  };
  if (typeof res === 'string') {
    result = Object.assign(result, { errmsg: res });
  }
  if (res && typeof res === 'object') {
    result = {
      status: res.status,
      statusText: res.statusText,
      errcode: res.body?.errcode ?? res.errcode,
      errmsg: res.body?.errmsg ?? res.errmsg ?? res.message
    };
  }
  return result;
};

const request = async (options, dispatch, getState) => {
  const { url, endpoint, needAuth = true, ...rest } = options;
  const opts = {
    url: url || `${apiUrl}${endpoint}`,
    mode: 'cors',
    ...rest
  };

  const token = needAuth ? await getToken(dispatch, getState) : undefined;
  if (needAuth) opts.headers = { ...opts.headers, Authorization: `Bearer ${token}` };
  try {
    // hahoorequest 会给空 PUT 添加 JSON Content-Type，后端会按缺失 JSON 拒绝。
    if (opts.method === 'PUT' && opts.body === undefined && !opts.qs) {
      const { url: target, ...init } = opts;
      const response = await fetch(target, init);
      const body = response.status === 204 ? null : await response.json().catch(() => null);
      const res = { status: response.status, statusText: response.statusText, headers: response.headers, body };
      if (!response.ok) throw responseError(res);
      return res;
    }
    return await hrequest(opts);
  } catch (error) {
    if (needAuth && error.status === 401) await invalidateSession(dispatch, getState, token).catch(() => {});
    throw error;
  }
};
export { apiUrl, request, responseError, hrequest };
