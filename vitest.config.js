import { fileURLToPath } from 'node:url';
import { transformWithOxc } from 'vite';
import { defineConfig } from 'vitest/config';
import createViteConfig from './vite.config.mjs';

const app = createViteConfig({ command: 'serve', mode: 'development', isPreview: false });

export default defineConfig({
  // 共享实际编译、别名和环境定义，不启动 HTML、Mock 或源码写入服务。
  plugins: [
    {
      name: 'article-template-test-resolution',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('/docs/templates/redux/integration/index.js')) return transformWithOxc(code, id, { lang: 'jsx' });
      },
      resolveId(source, importer) {
        if (!importer?.endsWith('/docs/templates/redux/integration/index.js') || !['./actions', './selectors'].includes(source)) return;
        return fileURLToPath(new URL(`./docs/templates/redux/requestId/${source.slice(2)}.js`, import.meta.url));
      }
    },
    ...app.plugins.filter(plugin => !['app-html-template', 'design-project-save'].includes(plugin.name))
  ],
  resolve: app.resolve,
  define: app.define,
  css: app.css,
  server: { hmr: false },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.js', 'tests/components/**/*.test.jsx'],
    setupFiles: ['./tests/setup.js'],
    globals: false,
    clearMocks: true,
    restoreMocks: true,
    maxWorkers: 2
  }
});
