import { test, expect } from './fixture.ts'
import { join } from 'node:path'

test('确认目标后仅读取默认分支最新提交并打开指定行', async ({ studio, page }) => {
  await studio.open()
  await page.getByLabel('仓库链接').fill(studio.url)
  await page.getByLabel('工作区目录').fill(studio.workspace)
  await page.getByRole('button', { name: '预览下载位置' }).click()
  await expect(page.getByText(join(studio.workspace, 'reader'), { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '确认下载' }).click()
  await page.getByRole('button', { name: 'reader.ts', exact: true }).click()
  await page.getByLabel('跳转到行').fill('2')
  await page.getByRole('button', { name: '跳转', exact: true }).click()
  await expect(page.locator('[aria-current="location"]')).toContainText('skip')
  const copy = join(studio.workspace, 'reader')
  expect(studio.git(copy, 'rev-list', '--count', 'HEAD')).toBe('1')
  expect(studio.git(copy, 'branch', '--show-current')).toBe('trunk')
  expect(studio.git(copy, 'branch', '-r')).not.toContain('side')
  await expect(page.getByText(studio.git(copy, 'rev-parse', 'HEAD'), { exact: true })).toBeVisible()
})
