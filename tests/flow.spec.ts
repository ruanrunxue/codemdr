import { test, expect } from './fixture.ts'
test('静态流程两条分支、步进和局部待确认仍可核查', async ({ studio, page }) => {
  await studio.open()
  await studio.selectModel()
  await studio.importRepo()
  await page.getByRole('button', { name: '为何跳过文件？', exact: true }).click()
  await page.getByRole('button', { name: '展开流程图' }).click()
  const viewer = page.frameLocator('iframe[title="源码关系画布"]')
  await expect(viewer.getByText('检查标记', { exact: true }).first()).toBeVisible({
    timeout: 20000,
  })
  await expect(page.getByText('检查标记 → 隐藏 → 跳过文件')).toBeVisible()
  await expect(page.getByText('检查标记 → 可见 → 读取文件')).toBeVisible()
  await expect(page.getByText('检查标记 → hidden 为真 → 读取文件（待确认）')).toBeVisible()
  await expect(page.getByText('读取文件 → 回到入口 → 检查标记（待确认）')).toBeVisible()
  await expect(page.getByText('检查标记 → 读取配置 → 外部配置（待确认）')).toBeVisible()
  await expect(
    page.getByText('检查标记 → 可见 → 读取文件').getByRole('button', { name: 'reader.ts:3' }),
  ).toBeVisible()
  await page.getByRole('button', { name: '下一步', exact: true }).click()
  await expect(page.getByLabel('当前步骤')).toContainText('命中条件后跳过')
  const selected = viewer.getByText('跳过文件', { exact: true }).first()
  await expect
    .poll(async () =>
      selected.evaluate((label) => {
        const color = window.parent.getComputedStyle(window.parent.document.body).color
        const outline = [...document.querySelectorAll('svg [stroke]')].find(
          (el) => el.getAttribute('stroke') === color,
        )
        if (!outline) return false
        const shape = outline.getBoundingClientRect()
        const text = label.getBoundingClientRect()
        const x = text.left + text.width / 2
        const y = text.top + text.height / 2
        return shape.left <= x && x <= shape.right && shape.top <= y && y <= shape.bottom
      }),
    )
    .toBe(true)
  await page.getByRole('button', { name: '打开当前步骤源码' }).click()
  await expect(page.locator('[aria-current="location"]')).toContainText("return 'skip'")
  await page.getByRole('button', { name: '教学图', exact: true }).click()
  await viewer.getByText('读取文件', { exact: true }).first().click()
  await expect(page.locator('[aria-current="location"]')).toContainText("return 'read'")
  await page.getByRole('button', { name: '教学图', exact: true }).click()
  await expect(page.getByText('外部配置 的源码位置待确认')).toBeVisible()
})

test('节点追问带上步骤与引用，切换知识点和重启后仍在所属对话', async ({ studio, page }) => {
  await studio.open()
  await studio.selectModel()
  await studio.importRepo()
  await page.getByRole('button', { name: '为何跳过文件？', exact: true }).click()
  await page.getByRole('button', { name: '展开流程图' }).click()
  await page.getByRole('button', { name: '下一步', exact: true }).click()
  await page.getByRole('textbox', { name: '知识点问题', exact: true }).fill('这一步的条件是什么？')
  await page.getByRole('button', { name: '提交知识点问题' }).click()
  await expect(page.getByText('当前步骤在第二行检查隐藏标记。', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '怎样读取文件？', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '知识点问题', exact: true })).toBeVisible()
  await expect(page.getByText('这一步的条件是什么？', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '为何跳过文件？', exact: true }).click()
  await expect(page.getByText('当前步骤在第二行检查隐藏标记。', { exact: true })).toBeVisible()
  await studio.restart()
  await studio.open()
  await page.getByRole('button', { name: /reader · one/ }).click()
  await expect(page.getByText('当前步骤在第二行检查隐藏标记。', { exact: true })).toBeVisible()
})
