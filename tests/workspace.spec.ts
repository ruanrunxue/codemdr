import { test, expect } from './fixture.ts'
import { rename } from 'node:fs/promises'
import { join } from 'node:path'

test('确认目标后仅读取默认分支最新提交并打开指定行', async ({ studio, page }) => {
  await studio.open()
  await page.getByLabel('仓库链接').fill(studio.url)
  await page.getByRole('button', { name: '预览下载位置' }).click()
  await page.getByLabel('工作区目录').fill(studio.workspace)
  await expect(page.getByText(join(studio.workspace, 'reader'), { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /确认下载|打开已有仓库/ }).click()
  await page.getByRole('button', { name: '浏览源码' }).click()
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

test('同源复用、同名隔离并在重启后恢复', async ({ studio, page }) => {
  async function importUrl(url: string) {
    await studio.open()
    await page.getByLabel('仓库链接').fill(url)
    await page.getByRole('button', { name: '预览下载位置' }).click()
    await page.getByLabel('工作区目录').fill(studio.workspace)
    await page.getByRole('button', { name: /确认下载|打开已有仓库/ }).click()
    await expect(page.getByRole('heading', { name: 'reader', exact: true })).toBeVisible()
  }
  await importUrl(studio.url)
  await importUrl(studio.url)
  await importUrl('https://example.org/two/reader.git')
  await studio.restart()
  await studio.open()
  await expect(page.getByRole('button', { name: /^reader · / })).toHaveCount(2)
  await page.getByRole('button', { name: /reader · one/ }).click()
  await page.getByRole('button', { name: '浏览源码' }).click()
  await expect(page.getByRole('button', { name: 'reader.ts' })).toBeVisible()
  await page.getByRole('button', { name: /reader · two/ }).click()
  await expect(page.getByRole('heading', { name: '项目概览', exact: true })).toHaveCount(1)
  await rename(join(studio.workspace, 'reader'), join(studio.root, 'moved-copy'))
  await importUrl(studio.url)
  await expect(page.getByRole('button', { name: /^reader · / })).toHaveCount(2)
})

test('后台建立真实索引并在重建期间阅读源码', async ({ studio, page }) => {
  await studio.open()
  await studio.importRepo()
  await page.getByRole('button', { name: '浏览源码' }).click()
  await page.getByRole('button', { name: 'reader.ts', exact: true }).click()
  await expect(page.getByText(/索引就绪/)).toBeVisible({ timeout: 20000 })
  await expect(page.getByText(/typescript/i).first()).toBeVisible()
  await page.getByRole('button', { name: '重建索引' }).click()
  await expect(page.locator('pre')).toContainText('return')
  await expect(page.getByText(/索引就绪/)).toBeVisible({ timeout: 20000 })
})
