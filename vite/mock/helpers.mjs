export const respond = (res, { status, body }) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

export const ok = (data = {}) => ({ status: 200, body: { errcode: 0, errmsg: 'ok', ...data } });
export const fail = (status, errmsg, errcode = status) => ({ status, body: { errcode, errmsg } });
export const token = req => req.headers.authorization?.replace(/^Bearer /, '');

export const readJson = async req => {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body) > 65536) throw new Error('请求体过大');
  }
  const parsed = JSON.parse(body || '{}');
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('请求体必须为 JSON 对象');
  return parsed;
};
