import { createHash } from 'node:crypto';
import { fail, respond } from './mock/helpers.mjs';
import { routes } from './mock/routes.mjs';

const hash = value => createHash('md5').update(value).digest('hex');

function matchPath(template, segments) {
  const parts = template.split('/');
  if (parts.length !== segments.length) return null;

  const params = {};
  for (const [index, part] of parts.entries()) {
    const value = segments[index];
    if (part.startsWith('{') && part.endsWith('}')) {
      if (!value) return null;
      params[part.slice(1, -1)] = value;
    } else if (part !== value) return null;
  }
  return params;
}

export function createMockMiddleware(state = { sessions: new Map(), password: hash('admin123') }) {
  return async (req, res, next) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (!/^\/api(?:\/|$)/.test(pathname)) return next();
    const path = pathname.slice(4).replace(/\/+$/, '') || '/';
    try {
      const segments = path.split('/');
      for (const route of routes) {
        if (route.method !== req.method) continue;
        const params = matchPath(route.path, segments);
        if (params) return respond(res, await route.handler({ req, params, state }));
      }
      return respond(res, fail(404, `尚未配置模拟接口：${req.method} ${path}`));
    } catch (error) {
      return respond(res, fail(400, error instanceof SyntaxError ? '请求体不是有效 JSON' : error.message));
    }
  };
}

export function mockApi() {
  return {
    name: 'app-mock-api',
    apply: 'serve',
    configureServer(server) {
      // 配置重载会重新创建插件；会话在同一进程、同一项目内延续。
      const key = Symbol.for('react-boilerplate:mock-api');
      const stores = (globalThis[key] ||= new Map());
      const root = server.config.root;
      if (!stores.has(root)) stores.set(root, { sessions: new Map(), password: hash('admin123') });
      server.config.logger.info('[mock] 本地模拟后端已启用，账号：admin；初始密码：admin123。Vite 重载保留会话，停止进程后重置。');
      server.middlewares.use(createMockMiddleware(stores.get(root)));
    }
  };
}
