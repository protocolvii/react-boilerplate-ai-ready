import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';
import { test, expect } from './fixtures.js';

test.beforeEach(async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('admin123');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL('/equipment');
});

test('设备参数纠正后，编辑和删除冲突都刷新当前页', async ({ page }) => {
  await page.goto('/equipment?page=abc&per_page=30&keyword=EQ');
  await expect(page).toHaveURL('/equipment?page=1&per_page=10&keyword=EQ');
  await page.goto('/equipment?page=2&per_page=10&keyword=EQ');
  await page.route('**/api/equipment/*', route => route.fulfill({ status: 409, json: { errcode: 100003, errmsg: '设备检测中，禁止修改或删除' } }));
  for (const action of ['编辑', '删除']) {
    await page.getByRole('button', { name: action, exact: true }).first().click();
    const dialog = page.getByRole(action === '编辑' ? 'dialog' : 'alertdialog');
    const refresh = page.waitForResponse(response => {
      const url = new URL(response.url());
      return url.pathname === '/api/equipment' && url.searchParams.get('page') === '2' && url.searchParams.get('per_page') === '10' && url.searchParams.get('keyword') === 'EQ';
    });
    await dialog.getByRole('button', { name: action === '编辑' ? '保存' : '删除' }).click();
    await refresh;
    if (action === '删除') await expect(dialog.getByRole('alert')).toHaveText('设备检测中，禁止修改或删除');
    await dialog.getByRole('button', { name: '取消' }).click();
  }
});

const { paths, components } = load(readFileSync('contracts/openapi.yaml', 'utf8'));
for (const [action, method] of [
  ['新增设备', 'POST'],
  ['编辑', 'PUT'],
  ['删除', 'DELETE']
]) {
  test(action + '断网后提示核实并只刷新列表', async ({ page }) => {
    const writes = [];
    await page.route('**/api/equipment**', route => {
      const request = route.request();
      if (request.method() === 'GET') return route.continue();
      writes.push(request);
      return route.abort('connectionreset');
    });
    await page.goto('/equipment?page=1&per_page=20&keyword=EQ&status=0');
    await expect(page.getByRole('button', { name: '编辑', exact: true }).first()).toBeVisible();
    await page.getByRole('button', { name: action, exact: true }).first().click();
    const dialog = page.getByRole(method === 'DELETE' ? 'alertdialog' : 'dialog');
    if (method === 'POST') {
      await dialog.getByLabel('设备编号').fill('EQ-NEW');
      await dialog.getByLabel('设备名称').fill('新增测试');
    }
    const refresh = page.waitForResponse(response => new URL(response.url()).pathname === '/api/equipment' && response.request().method() === 'GET');
    await dialog.getByRole('button', { name: method === 'DELETE' ? '删除' : '保存' }).click();
    const query = new URL((await refresh).url()).searchParams;
    expect([...query.keys()].sort()).toEqual(
      paths['/equipment'].get.parameters
        .filter(param => param.in === 'query')
        .map(param => param.name)
        .sort()
    );
    expect(Object.fromEntries(query)).toEqual({ page: '1', per_page: '20', keyword: 'EQ', status: '0' });
    await expect(page.getByText('未能确认本次保存结果，请刷新列表核实后再操作。')).toBeVisible();
    await expect(dialog).toBeVisible();
    expect(writes).toHaveLength(1);
    expect(writes[0].method()).toBe(method);
    if (method !== 'DELETE') {
      const operation = method === 'POST' ? paths['/equipment'].post : paths['/equipment/{id}'].put;
      const ref = operation.requestBody.content['application/json'].schema.$ref;
      expect(Object.keys(writes[0].postDataJSON()).sort()).toEqual([...components.schemas[ref.split('/').pop()].required].sort());
    }
  });
}

test('删除已失效设备时显示服务端返回的具体原因', async ({ page }) => {
  await page.route('**/api/equipment/*', route => route.fulfill({ status: 404, json: { errcode: 100001, errmsg: '设备不存在或已删除' } }));
  await page.getByRole('button', { name: '删除', exact: true }).first().click();
  const dialog = page.getByRole('alertdialog');
  await dialog.getByRole('button', { name: '删除' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('设备不存在或已删除');
});
