import { test, expect } from './fixtures.js';

test('设备参数纠正后，编辑和删除冲突都刷新当前页', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('用户名', { exact: true }).fill('admin');
  await page.getByLabel('密码', { exact: true }).fill('admin123');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL('/equipment');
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
