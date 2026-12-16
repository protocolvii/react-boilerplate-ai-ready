import { test, expect } from './fixtures.js';
import { login, noPageOverflow, choose } from './helpers.js';

test('设备分类直达、刷新、新增、改名移动与删除', async ({ page }, testInfo) => {
  await login(page);
  await page.goto('/equipment-category');
  const name = '测试仪器' + testInfo.project.name;
  const row = page.getByRole('row').filter({ hasText: name });
  const button = name => page.getByRole('button', { name, exact: true });
  await expect(page.getByRole('table')).toBeVisible();
  await noPageOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('categories.png'), fullPage: true });
  await button('新增分类').click();
  await button('保存').click();
  await expect(page.getByText('请输入分类名称')).toBeVisible();
  const input = page.getByLabel('分类名称', { exact: true });
  await input.fill('  ' + '😀'.repeat(201) + '  ');
  await button('保存').click();
  await expect(page.getByText('分类名称不能超过 200 个字符')).toBeVisible();
  await input.fill('  ' + name + '😀'.repeat(200 - name.length) + '  ');
  await choose(page, '上级分类', '动力设备');
  await button('保存').click();
  await expect(row).toContainText('动力设备');
  await page.reload();
  await row.getByRole('button', { name: '编辑' }).click();
  await page.getByLabel('分类名称', { exact: true }).fill(name + '二');
  await choose(page, '上级分类', '顶层');
  await button('保存').click();
  await expect(row).toContainText(name + '二');
  await expect(row).toContainText('顶层');
  await row.getByRole('button', { name: '删除' }).click();
  await button('确认删除').click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByRole('table')).toBeVisible();
  await expect(row).toHaveCount(0);
});

test('目录失败可重试并展示空目录', async ({ page }) => {
  await login(page);
  await page.route('**/api/equipment-category', route => route.fulfill({ json: [] }));
  await page.route('**/api/equipment-category', route => route.abort('failed'), { times: 1 });
  await page.goto('/equipment-category');
  await expect(page.getByText('分类加载失败')).toBeVisible();
  await page.getByRole('button', { name: '重试' }).click();
  await expect(page.getByText('暂无设备分类')).toBeVisible();
});

test('编辑时隐藏自身与后代，重名后保留输入', async ({ page }) => {
  await login(page);
  await page.goto('/equipment-category');
  await page
    .getByRole('row')
    .filter({ hasText: /^动力设备/ })
    .getByRole('button', { name: '编辑' })
    .click();
  await page.getByRole('combobox', { name: '上级分类' }).click();
  await expect(page.getByRole('option', { name: '顶层' })).toBeVisible();
  await expect(page.getByRole('option', { name: /动力设备|电动机|空压机/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  const input = page.getByLabel('分类名称', { exact: true });
  await input.fill('检测设备');
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page.getByText('同一上级下分类名称重复')).toBeVisible();
  await expect(input).toHaveValue('检测设备');
});
