import { test, expect } from './fixture.ts'
test('从浏览器选择 Pi 模型并阅读当前仓库的初步概览', async ({ studio, page }) => {
  await studio.open()
  await page.getByRole('button', { name: '教学模型', exact: true }).click()
  await page.getByLabel('可用模型').selectOption({ label: 'fixture / reader' })
  await page.getByRole('button', { name: '使用此模型' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await studio.importRepo()
  await expect(page.getByText(/Reader 帮助开发者读取文件/)).toBeVisible()
})

test('仓库问答提供可打开的当前提交引用并可在重启后继续', async ({ studio, page }) => {
  await studio.open()
  await studio.selectModel()
  await studio.importRepo()
  await expect(page.getByText(/索引就绪/)).toBeVisible()
  await page.getByLabel('仓库问题').fill('何时会跳过文件？')
  await page.getByRole('button', { name: '提交仓库问题' }).click()
  const answer = page.getByRole('article').filter({ hasText: '何时会跳过文件？' })
  await answer.getByRole('button', { name: 'reader.ts:2', exact: true }).click()
  await expect(page.locator('[aria-current="location"]')).toContainText("return 'skip'")
  await studio.restart()
  await studio.open()
  await page.getByRole('button', { name: /reader · one/ }).click()
  await expect(page.getByText('何时会跳过文件？', { exact: true })).toBeVisible()
})

test('概览用可交互的模块图连接源码并提供可选自测', async ({ studio, page }) => {
  await studio.open()
  await studio.selectModel()
  await studio.importRepo()
  await page.getByRole('button', { name: '查看模块图' }).click()
  await expect(page.locator('.tl-container')).toBeVisible({ timeout: 15000 })
  await page.getByRole('button', { name: '文件读取模块', exact: true }).click()
  await expect(page.locator('[aria-current="location"]')).toContainText('function read')
  await page.getByRole('button', { name: '概览自测' }).click()
  await expect(page.getByText('哪个模块决定跳过文件？')).toBeVisible()
})

test('浏览器通过 Pi 发起和取消 ChatGPT 授权', async ({ studio, page }) => {
  await studio.open()
  await page.getByRole('button', { name: '教学模型', exact: true }).click()
  await page.getByLabel('登录方式').selectOption('openai-codex:oauth')
  await page.getByRole('button', { name: '开始登录' }).click()
  await page
    .getByRole('combobox', { name: 'Select OpenAI Codex login method:' })
    .selectOption({ label: 'Browser login (default)' })
  await page.getByRole('button', { name: '提交', exact: true }).click()
  await expect(page.getByRole('link', { name: '打开授权页面' })).toHaveAttribute(
    'href',
    /^https:\/\/auth\.openai\.com\//,
  )
  await page.getByRole('button', { name: '取消登录' }).click()
  await expect(page.getByRole('link', { name: '打开授权页面' })).toHaveCount(0)
})

test('索引未覆盖的源码可按正文搜索并核对引用', async ({ studio, page }) => {
  const upstream = studio.root + '/upstream'
  studio.git(upstream, 'mv', 'reader.ts', 'reader.unparsed')
  studio.git(upstream, 'rm', 'README.md')
  studio.git(upstream, 'commit', '-qm', 'unsupported source format')
  await studio.open()
  await studio.selectModel()
  await studio.importRepo()
  await expect(page.getByRole('status').filter({ hasText: /索引就绪|索引不可用/ })).toBeVisible({
    timeout: 20000,
  })
  await page.getByLabel('仓库问题').fill('搜索未索引的文件，什么条件下会跳过？')
  await page.getByRole('button', { name: '提交仓库问题' }).click()
  const answer = page.getByRole('article').filter({ hasText: '搜索未索引的文件' })
  await answer.getByRole('button', { name: 'reader.unparsed:2' }).click()
  await expect(page.locator('[aria-current="location"]')).toContainText("if (hidden) return 'skip'")
})
