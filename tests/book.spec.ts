import { writeFile } from 'node:fs/promises'
import { openRecords } from '../packages/learning-records/index.ts'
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
  await expect(book.getByText('README.md 介绍了 Reader 的文件筛选用途。')).toBeVisible()
  await expect(book.getByText('reader.ts 根据隐藏标记返回读取或跳过的决定。')).toBeVisible()
  const sha = studio.git(studio.root + '/upstream', 'rev-parse', 'HEAD')
  await expect(book.getByText(sha.slice(0, 12))).toHaveAttribute('title', sha)
  studio.stopFixtureModel()
  await studio.restart()
  await studio.open()
  await page.getByRole('button', { name: /reader · one/ }).click()
  await page.getByRole('tab', { name: '源码书' }).click()
  await expect(book.getByRole('heading', { name: '模块边界' })).toBeVisible()
  await expect(book.getByText('README.md 介绍了 Reader 的文件筛选用途。')).toBeVisible()
  await expect(book.getByText('reader.ts 根据隐藏标记返回读取或跳过的决定。')).toBeVisible()
})

test('旧版总览可先读已保存的章，恢复模型后沿原目录续写', async ({ studio, page }) => {
  await studio.open()
  await studio.selectModel()
  await studio.importRepo()
  const [{ id, sha }] = await (await page.request.get(studio.address + '/api/repos')).json()
  const response = await page.request.post(studio.address + '/api/repos/' + id + '/book')
  expect(response.ok()).toBe(true)
  const { outline } = await response.json()
  const records = openRecords(studio.root + '/state')
  const key = 'book:v1:' + sha
  try {
    records.write(id, key + ':outline', outline)
    records.write(id, key + ':plan', null)
    records.write(id, key + ':outline-draft', null)
    records.write(id, key + ':init', null)
    records.write(id, key + ':overview:0', {
      sections: ['第一章定位了入口，决策表示输入到结果的映射。'],
    })
    records.write(id, key + ':overview:1', { sections: ['源码组织'] })
    records.write('platform', 'model', null)
  } finally {
    records.close()
  }
  await page.getByRole('tab', { name: '源码书' }).click()
  const book = page.getByRole('article', { name: '源码书' })
  const previous = book.getByText('第一章定位了入口，决策表示输入到结果的映射。')
  await expect(previous).toBeVisible()
  await expect(book.getByRole('alert')).toContainText('教学模型')
  await studio.selectModel()
  await expect(book.getByText('reader.ts 根据隐藏标记返回读取或跳过的决定。')).toBeVisible()
  await expect(previous).toBeVisible()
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
      page.waitForResponse(
        (response) => response.request().method() === 'POST' && response.url().endsWith('/book'),
        { timeout: 31 * 60_000 },
      ),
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
