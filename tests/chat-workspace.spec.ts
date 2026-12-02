import { test, expect } from './fixture.ts'

test('对话区保留范围草稿、支持中文输入法与换行，并在原消息旁打开源码', async ({
  studio,
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await studio.open()
  await expect(page.getByRole('heading', { name: '今天想读哪个代码仓？' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('desktop-home.png') })
  await studio.selectModel()
  await studio.importRepo()
  await expect(page.getByText(/Reader 帮助开发者读取文件/)).toBeVisible()
  await expect(page.getByText(/索引就绪/)).toBeVisible({ timeout: 20000 })
  const box = page.locator('.composer textarea')
  const scope = page.getByRole('combobox', { name: '提问范围' })
  await expect(box).toHaveCount(1)
  await box.fill('仓库草稿')
  await scope.selectOption('course')
  await box.fill('课程草稿')
  await scope.selectOption('repo')
  await expect(box).toHaveValue('仓库草稿')
  await box.focus()
  await box.press('End')
  await box.press('Shift+Enter')
  await expect(box).toHaveValue('仓库草稿\n')
  await box.dispatchEvent('compositionstart')
  await box.press('Enter')
  await expect(page.getByRole('article')).toHaveCount(0)
  await box.dispatchEvent('compositionend')
  await page.route(
    '**/api/repos/*/questions',
    (route) => route.fulfill({ status: 503, json: { message: '模型暂时不可用' } }),
    { times: 1 },
  )
  await box.fill('何时会跳过文件？')
  await box.press('Enter')
  await expect(page.getByRole('alert').filter({ hasText: '模型暂时不可用' })).toBeVisible()
  await expect(box).toHaveValue('何时会跳过文件？')
  await page.getByRole('button', { name: '重新发送' }).click()
  const turn = page.getByRole('article').filter({ hasText: '何时会跳过文件？' })
  const ref = turn.getByRole('button', { name: 'reader.ts:2', exact: true })
  await expect(ref).toBeVisible()
  await scope.selectOption('course')
  await expect(box).toHaveValue('课程草稿')
  await expect(turn).toHaveCount(0)
  await scope.selectOption('repo')
  await ref.click()
  await expect(page.locator('[aria-current="location"]')).toContainText("return 'skip'")
  await expect(turn).toBeVisible()
  await page.screenshot({ path: info.outputPath('desktop-source.png') })
  await page.getByRole('button', { name: '关闭阅读面板' }).click()
  await expect(ref).toBeFocused()
  await page.getByRole('button', { name: '查看模块图' }).click()
  await expect(
    page.frameLocator('iframe[title="源码关系画布"]').getByText('文件读取模块').first(),
  ).toBeVisible({ timeout: 20000 })
  await page.screenshot({ path: info.outputPath('desktop-canvas.png') })
})

test('手机全屏阅读、关闭返回对话、侧栏搜索和主题切换', async ({ studio, page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await studio.open()
  await expect(page.getByRole('textbox', { name: '仓库链接' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('mobile-home.png') })
  await studio.selectModel()
  await studio.importRepo()
  await page.getByRole('button', { name: '浏览源码' }).click()
  const sheet = page.getByRole('dialog', { name: '阅读面板' })
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: 'reader.ts', exact: true }).click()
  await expect(sheet.locator('.code-pane pre')).toContainText("return 'read'")
  const bounds = await sheet.boundingBox()
  expect(bounds?.width).toBe(390)
  await page.screenshot({ path: info.outputPath('mobile-source.png') })
  await sheet.getByRole('button', { name: '关闭阅读面板' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: '仓库问题' })).toBeVisible()
  await page.getByRole('button', { name: '展开侧栏' }).click()
  await page.getByRole('button', { name: '切换深色外观' }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.getByRole('button', { name: '搜索学习记录' }).click()
  await page.getByLabel('搜索仓库').fill('one')
  await page.getByRole('dialog').getByRole('button', { name: 'reader · one' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText(/Reader 帮助开发者读取文件/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.screenshot({ path: info.outputPath('mobile-dark-chat.png') })
})

test('长对话从中段打开引用后保持阅读位置，切换范围时延迟回答回到原会话', async ({
  studio,
  page,
}, info) => {
  await studio.open()
  await studio.selectModel()
  await studio.importRepo()
  const turns = Array.from({ length: 22 }, (_, i) => ({
    question: '问题 ' + i,
    text: '这段源码如何读取文件？'.repeat(16),
    refs: [{ path: 'reader.ts', line: 2 }],
    uncertain: false,
  }))
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/repos/*/questions', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: turns })
      return
    }
    await gate
    turns.push({ ...turns[0], question: '正在提交的问题', text: '已核对当前仓库。' })
    await route.fulfill({ json: turns })
  })
  const scope = page.getByRole('combobox', { name: '提问范围' })
  await scope.selectOption('course')
  await scope.selectOption('repo')
  const mid = page.getByRole('article').nth(10)
  await mid.scrollIntoViewIfNeeded()
  const message = mid.locator('.user-message')
  const before = (await message.boundingBox())!.y
  await mid.getByRole('button', { name: 'reader.ts:2' }).click()
  await expect(page.locator('[aria-current="location"]')).toContainText('skip')
  await page.getByRole('button', { name: '关闭阅读面板' }).click()
  expect(Math.abs((await message.boundingBox())!.y - before)).toBeLessThan(4)
  await page.screenshot({ path: info.outputPath('desktop-history.png') })
  const box = page.locator('.composer textarea')
  await box.fill('正在提交的问题')
  await box.press('Enter')
  await scope.selectOption('course')
  await box.fill('另一门课的草稿')
  await expect(page.getByText('已核对当前仓库。')).toHaveCount(0)
  release()
  await scope.selectOption('repo')
  await expect(page.getByText('已核对当前仓库。')).toBeVisible()
  await scope.selectOption('course')
  await expect(box).toHaveValue('另一门课的草稿')
})
