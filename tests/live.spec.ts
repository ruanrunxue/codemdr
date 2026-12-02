import { test, expect } from './fixture.ts'
test.use({ liveModel: true })

test('@live 用已登录的真实模型对照样例源码验收节点追问', async ({ studio, page }) => {
  test.setTimeout(12 * 60_000)
  const model = process.env.CODEMDR_LIVE_MODEL
  if (!model)
    throw Error('请设置 CODEMDR_LIVE_MODEL 为模型菜单里的完整名称，例如 provider / model。')
  await studio.open()
  await studio.selectModel(model)
  await studio.importRepo()
  await expect(page.getByText(/索引就绪/)).toBeVisible({ timeout: 60_000 })
  const stations = page.getByRole('tabpanel', { name: '学习路线' }).getByRole('listitem')
  await stations.nth(1).getByRole('button').first().click({ timeout: 180_000 })
  await page.getByRole('button', { name: '下一步', exact: true }).click({ timeout: 300_000 })
  const question =
    '请根据 reader.ts 的 read 函数，逐一说明 hidden 为 true 和 false 时分别返回的字符串，并引用源码。'
  await page.getByLabel('知识点问题').fill(question)
  await page.getByRole('button', { name: '提交知识点问题' }).click()
  const answer = page
    .getByRole('article')
    .filter({ has: page.getByText(question, { exact: true }) })
    .last()
  await expect(answer).toContainText('skip', { timeout: 180_000 })
  await expect(answer).toContainText('read')
  await answer
    .getByRole('button', { name: /reader\.ts:[1234]/ })
    .first()
    .click()
  await expect(
    page.locator('pre').filter({ has: page.locator('[aria-current="location"]') }),
  ).toContainText("if (hidden) return 'skip'")
  await page.getByRole('button', { name: '项目概览', exact: true }).click()
  await stations.nth(1).getByRole('button').first().click()
  await expect(answer).toBeVisible()
  await studio.restart()
  await studio.open()
  await page.getByRole('button', { name: /reader · one/ }).click()
  await expect(answer).toBeVisible({ timeout: 90_000 })
})
