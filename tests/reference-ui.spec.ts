import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { test, expect } from './fixture.ts'

test.use({ viewport: { width: 1710, height: 860 } })

test('首页输入、工作台切换模型、搜索和外观与真实操作相连', async ({ studio, page }, info) => {
  const shot = async (name: string) => {
    await page.mouse.move(0, 859)
    await page.screenshot({ path: info.outputPath(name + '.png'), animations: 'disabled' })
  }
  await studio.open()
  const input = page.getByRole('textbox', { name: '仓库链接' })
  const composer = page.locator('.composer')
  await expect(input).toBeVisible()
  await expect(composer).toHaveCSS('width', '768px')
  await expect(composer).toHaveCSS('height', '52px')
  await shot('01-home')
  await page.getByRole('button', { name: '收起侧栏' }).click()
  await expect(page.locator('[data-slot=sidebar-container]')).toHaveCSS('width', '56px')
  await input.fill(studio.url)
  await expect(composer).toHaveCSS('height', '104px')
  await shot('02-draft')
  await input.fill('')
  await page.getByRole('button', { name: '展开侧栏' }).click()
  await expect(page.locator('[data-slot=sidebar-container]')).toHaveCSS('width', '260px')
  await page.getByRole('button', { name: '学习工具', exact: true }).click()
  await expect(page.getByRole('menuitem', { name: '选择工作区' })).toBeVisible()
  await shot('05-tools')
  await page.getByRole('menuitem', { name: '选择工作区' }).click()
  await expect(page.getByLabel('工作区目录')).not.toBeEmpty()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '设置', exact: true }).click()
  await shot('06-settings')
  await page.getByRole('button', { name: '选择外观' }).click()
  await shot('07-themes')
  await page.getByRole('menuitemradio', { name: '深色' }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.getByRole('button', { name: '选择外观' }).click()
  await page.getByRole('menuitemradio', { name: '浅色' }).click()
  await page.getByRole('button', { name: '返回', exact: true }).click()
  await page.getByRole('button', { name: '收起侧栏', exact: true }).click()
  await input.fill(studio.url)
  await page.getByRole('button', { name: '教学模型', exact: true }).click()
  await expect(page.getByLabel('登录方式')).toBeVisible()
  await shot('08-account')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '展开侧栏', exact: true }).click()
  await page.getByRole('button', { name: '源码工作台', exact: true }).click()
  await expect(page.locator('[data-slot=sidebar-container]')).toHaveCSS('width', '340px')
  await expect(page.getByRole('heading', { name: '我们要研究哪个仓库？' })).toBeVisible()
  await shot('09-workbench')
  await page.getByRole('button', { name: '学习工具', exact: true }).click()
  await shot('10-workbench-tools')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '切换工作台模型' }).click()
  const model = page.getByRole('menuitem', { name: 'fixture / reader', exact: true })
  await expect(model).toBeVisible()
  await shot('11-models')
  await model.click()
  await expect(page.getByRole('button', { name: '切换工作台模型' })).toContainText('reader')
  await page.getByRole('button', { name: '搜索学习记录' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await shot('12-search')
  await page.getByRole('tab', { name: '课程', exact: true }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '外观设置', exact: true }).click()
  await expect(page.locator('.theme-samples button[aria-pressed=true]')).toContainText('浅色')
  await shot('13-appearance')
  await page.getByRole('button', { name: '探索菜单' }).click()
  await shot('14-explore')
  await page.getByRole('menuitem', { name: '教学工具' }).click()
  await expect(page.getByRole('button', { name: /CodeGraph 在本机索引源码/ })).toBeVisible()
  await shot('17-integrations')
})

test('仓库空间、课程发现、教学图库打开 SQLite 中的课程及对应源码', async ({
  studio,
  page,
}, info) => {
  const shot = (name: string) =>
    page.screenshot({ path: info.outputPath(name + '.png'), animations: 'disabled' })
  await studio.open()
  await studio.selectModel()
  await studio.importRepo()
  await expect(page.getByRole('button', { name: '为何跳过文件？', exact: true })).toBeVisible({
    timeout: 20000,
  })
  await page.getByRole('button', { name: '仓库空间', exact: true }).click()
  const repos = page.locator('.repo-list')
  await expect(repos.getByRole('button')).toContainText('reader · one')
  await shot('18-library')
  await page.getByRole('button', { name: '网格视图' }).click()
  await expect(page.locator('.repo-grid')).toBeVisible()
  await page.getByLabel('搜索本地仓库').fill('absent')
  await expect(page.getByText('没有匹配的仓库')).toBeVisible()
  await page.getByLabel('搜索本地仓库').fill('')
  await page.getByRole('button', { name: '列表视图' }).click()
  await page.getByRole('button', { name: '创建', exact: true }).click()
  await expect(page.getByLabel('工作区目录')).not.toBeEmpty()
  await shot('19-create')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '探索课程', exact: true }).click()
  await expect(page.getByRole('button', { name: /为何跳过文件.*reader/ })).toBeVisible()
  await shot('15-discover')
  await page.getByRole('button', { name: /为何跳过文件.*reader/ }).click()
  await expect(page.locator('.lesson-prose')).toContainText('隐藏标记决定文件能否被读取。')
  await page.getByRole('button', { name: '教学图库', exact: true }).click()
  await expect(page.locator('.gallery-card')).toHaveCount(4)
  await page
    .locator('.gallery-card img')
    .evaluateAll((images) => Promise.all(images.map((el) => (el as HTMLImageElement).decode())))
  await shot('16-gallery')
  await page.getByRole('tab', { name: '源码流程', exact: true }).click()
  await expect(page.locator('.gallery-card')).toHaveCount(3)
  await page.locator('.gallery-card').filter({ hasText: '为何跳过文件？' }).click()
  const panel = page.getByRole('complementary', { name: '阅读面板' })
  await expect(panel.locator('iframe')).toBeVisible({ timeout: 20000 })
  await panel.getByRole('button', { name: '打开当前步骤源码' }).click()
  await expect(panel.locator('[aria-current="location"]')).toBeVisible()
  await panel.getByRole('button', { name: '关闭阅读面板' }).click()
  await page.getByRole('button', { name: '收起侧栏' }).click()
  const question = page.getByRole('textbox', { name: '知识点问题' })
  await question.fill('何时跳过文件？')
  await question.press('Enter')
  await expect(page.getByRole('article').getByRole('button', { name: '复制回答' })).toBeVisible({
    timeout: 20000,
  })
  await shot('node-chat')
  await page
    .getByRole('article')
    .getByRole('button', { name: /reader.ts:/ })
    .first()
    .click()
  await shot('cited-source')
  await page.getByRole('button', { name: '搜索学习记录' }).click()
  await page.getByRole('tab', { name: '对话', exact: true }).click()
  await page.getByLabel('搜索仓库').fill('何时跳过')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /何时跳过文件/ })
    .click()
  await expect(page.getByRole('article').filter({ hasText: '何时跳过文件？' })).toBeInViewport()
  await expect(page.getByRole('combobox', { name: '提问范围' })).toHaveValue('course')
})

test('窄屏工作台、教学图库和导入窗口保留可用的导航与输入', async ({ studio, page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await studio.open()
  await page.getByRole('button', { name: '展开侧栏' }).click()
  await page.getByRole('button', { name: '源码工作台', exact: true }).click()
  await page.getByRole('button', { name: '学习工具' }).click()
  await page.getByRole('menuitem', { name: '选择工作区' }).click()
  await expect(page.getByLabel('工作区目录')).not.toBeEmpty()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '展开侧栏' }).click()
  await page.getByRole('button', { name: '教学图库', exact: true }).click()
  await expect(page.getByRole('heading', { name: '教学图' })).toBeVisible()
  await page.getByRole('button', { name: '导入仓库', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.screenshot({ path: info.outputPath('mobile-import.png') })
  expect(errors).toEqual([])
})

test('长回答首屏、中段与文末引用保持相同阅读列宽', async ({ studio, page }, info) => {
  await studio.open()
  await studio.selectModel()
  await studio.importRepo()
  const [repo] = await (await page.request.get(studio.address + '/api/repos')).json()
  const question = 'Reader 如何决定跳过一个文件？请结合函数的输入和两个返回值讲解。'
  const text = [
    '当调用方传入隐藏标记时，Reader 会在读取分支之前检查它。这个函数的两个返回值可以直接从源码逐行核对。',
    '### 入口参数',
    '`read(hidden: boolean)` 接收一个布尔值。先确定调用方传进来的标记，就能知道接下来会走哪条分支。',
    '### 沿着源码走一遍',
    '1. 进入 `read`。当前调用的状态由参数 `hidden` 表达。\n2. 检查条件。如果标记为真，第二行立即返回 `skip`，这次调用到此结束。\n3. 如果标记为假，控制流继续向下，在第三行返回 `read`。',
    '> 逐行阅读时，留意 `return` 的位置。提前返回的分支不会再进入后续语句。',
    '### 对照输入与输出',
    '| 输入 | 命中位置 | 返回值 |\n| --- | --- | --- |\n| `true` | 条件分支 | `skip` |\n| `false` | 条件之后 | `read` |',
    '### 关键源码',
    "```ts\nexport function read(hidden: boolean) {\n  if (hidden) return 'skip'\n  return 'read'\n}\n```",
    '### 源码引用',
    '打开下方的行号，可以在当前提交中核对条件判断以及两种结果。',
  ].join('\n\n')
  const db = new DatabaseSync(join(studio.root, 'state', 'learning.sqlite'))
  try {
    db.prepare('INSERT OR REPLACE INTO learning(repo,key,data) VALUES(?,?,?)').run(
      repo.id,
      'chat',
      JSON.stringify([
        { question, text, refs: [{ path: 'reader.ts', line: 2, end: 3 }], uncertain: false },
      ]),
    )
  } finally {
    db.close()
  }
  await page.getByRole('button', { name: '搜索学习记录' }).click()
  await page.getByRole('tab', { name: '对话', exact: true }).click()
  await page.getByLabel('搜索仓库').fill('命中位置')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp('Reader 如何决定') })
    .click()
  await page.getByRole('button', { name: '收起侧栏' }).click()
  const message = page.getByRole('article').filter({ hasText: question })
  await expect(message.getByRole('table')).toBeAttached()
  await page.locator('.user-message').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await page.mouse.move(0, 859)
  await page.screenshot({ path: info.outputPath('03-chat.png'), animations: 'disabled' })
  const citation = message.getByRole('button', { name: 'reader.ts:2–3' })
  await citation.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('04-references.png'), animations: 'disabled' })
  await citation.click()
  await expect(page.locator('[aria-current="location"]')).toContainText("return 'skip'")
})
