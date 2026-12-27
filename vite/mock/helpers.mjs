export const respond = (res, { status, body }) => {
  res.setHeader('Cache-Control', 'no-store');
  if (status === 204) return res.writeHead(status).end();
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
};
export const ok = body => ({ status: 200, body });
export const fail = (status, errmsg, errcode = status) => ({ status, body: { errcode, errmsg } });
export const token = req => req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];

function invalid(status, message, code) {
  throw Object.assign(new Error(message), { response: fail(status, message, code) });
}
export const readJson = async req => {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) invalid(415, '不支持的 Content-Type', 400012);
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1048576) invalid(413, '请求体超过大小限制', 400011);
    chunks.push(chunk);
  }
  if (!size) invalid(400, '请求体不能为空', 400001);
  const parsed = JSON.parse(Buffer.concat(chunks).toString());
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) invalid(400, '请求体必须为 JSON 对象', 400010);
  return parsed;
};
