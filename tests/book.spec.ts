import { writeFile } from 'node:fs/promises'
import { test, expect } from './fixture.ts'

test('打开源码书可读到提交对应的篇章目录与总览，重启后可以重读', async ({ studio, page }) => {
  await studio.open()
  await studio.selectModel()
  await studio.importRepo()
  await page.getByRole('tab', { name: '源码书' }).click({ timeout: 10_000 })
  const book = page.getByRole('article', { name: '源码书' })
  const toc = book.getByRole('navigation', { name: '全书目录' })
  await expect(book.getByRole('heading', { name: 'Reader 设计与实现' })).toBeVisible()
  await expect(toc.getByText('文件筛选')).toBeVisible()
  await expect(toc.getByText('隐藏标记')).toBeVisible()
  await expect(toc.getByText('分支与返回值')).toBeVisible()
  await expect(book.getByRole('heading', { name: '模块边界' })).toBeVisible()
  await expect(book.getByText('Reader 提供文件读取判断。')).toBeVisible()
  await expect(book.getByText('reader.ts 根据隐藏标记返回读取或跳过的决定。')).toBeVisible()
  const sha = studio.git(studio.root + '/upstream', 'rev-parse', 'HEAD')
  await expect(book.getByText(sha.slice(0, 12))).toHaveAttribute('title', sha)
  studio.stopFixtureModel()
  await studio.restart()
  await studio.open()
  await page.getByRole('button', { name: /reader · one/ }).click()
  await page.getByRole('tab', { name: '源码书' }).click()
  await expect(book.getByRole('heading', { name: '模块边界' })).toBeVisible()
  await expect(book.getByText('Reader 提供文件读取判断。')).toBeVisible()
  await expect(book.getByText('reader.ts 根据隐藏标记返回读取或跳过的决定。')).toBeVisible()
})

test.describe('源码书样章审读', () => {
  test.use({ liveModel: true })
  test('@live 从真实仓库提交生成目录与总览', async ({ studio, page }, info) => {
    test.setTimeout(32 * 60_000)
    const model = process.env.CODEMDR_LIVE_MODEL
    if (!model) throw Error('请设置 CODEMDR_LIVE_MODEL 为模型菜单里的完整名称。')
    await studio.open()
    await studio.importRepo()
    await page.getByRole('tab', { name: '源码书' }).click()
    const book = page.getByRole('article', { name: '源码书' })
    await expect(book.getByRole('alert')).toContainText('教学模型')
    const [response] = await Promise.all([
      page.waitForResponse((response) => response.url().endsWith('/book'), { timeout: 31 * 60_000 }),
      studio.selectModel(model),
    ])
    if (!response.ok()) throw Error(await response.text())
    const contents = book.getByRole('navigation', { name: '全书目录' })
    await expect(contents).toBeVisible()
    expect(await contents.locator(':scope > ol > li').count()).toBeGreaterThanOrEqual(2)
    const overview = book.getByRole('region', { name: '总览正文' })
    await expect(overview).toContainText('reader.ts')
    await writeFile(info.outputPath('source-book.txt'), await book.innerText())
  })
})
