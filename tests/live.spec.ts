import type { Page } from '@playwright/test'
import { test, expect, type Studio } from './fixture.ts'
import { drawioCellId } from '../packages/teaching/drawio-id.ts'
import type { Diagram } from '../packages/teaching/diagrams.ts'

// Classify only the condition label, independently of where the arrow points.
function hiddenValue(label: string) {
  if (
    /false|!hidden|not hidden|visible|else|未隐藏|不隐藏|非隐藏|可见|否则|未命中|不成立|为假|^(否|no)$/i.test(
      label,
    )
  )
    return false
  if (/true|hidden|隐藏|命中|成立|为真|^(是|yes)$/i.test(label)) return true
  return undefined
}

async function acceptBranchLesson(studio: Studio, page: Page, model: string) {
  await studio.open()
  await studio.selectModel(model)
  await studio.importRepo()
  await expect(page.getByText(/索引就绪/)).toBeVisible({ timeout: 60_000 })
  const stations = page.getByRole('tabpanel', { name: '学习路线' }).getByRole('listitem')
  const station = stations
    .filter({ hasText: /跳过|隐藏|hidden|skip|分支/i })
    .first()
    .getByRole('button')
    .first()
  await station.click({ timeout: 180_000 })
  await page.getByRole('button', { name: '展开流程图' }).click({ timeout: 180_000 })
  await page.getByRole('button', { name: '下一步', exact: true }).click({ timeout: 300_000 })
  const download = page.getByRole('link', { name: '下载 draw.io 图' })
  await expect(download).toBeVisible({ timeout: 180_000 })
  const href = new URL((await download.getAttribute('href'))!, studio.address).href
  const graphResponse = await page.request.post(href.replace('/diagrams/', '/lessons/') + '/flow')
  expect(graphResponse.ok()).toBe(true)
  const graph: Diagram = await graphResponse.json()
  const xml = await (await page.request.get(href)).text()
  const arrows = await page.evaluate(
    (xml) =>
      [
        ...new DOMParser()
          .parseFromString(xml, 'application/xml')
          .querySelectorAll('mxCell[edge="1"]'),
      ].map((c) => ({
        from: c.getAttribute('source'),
        to: c.getAttribute('target'),
        label: new DOMParser().parseFromString(c.getAttribute('value') ?? '', 'text/html').body
          .textContent,
      })),
    xml,
  )
  const forks = new Map<string, Set<boolean>>()
  for (const edge of graph.edges.filter((e) => !e.uncertain)) {
    const hidden = hiddenValue(edge.label)
    if (hidden === undefined) continue
    const origin = graph.nodes.find((n) => n.id === edge.from)
    expect(origin?.ref?.path).toBe('reader.ts')
    expect([1, 2], edge.label).toContain(origin?.ref?.line)
    const target = graph.nodes.find((n) => n.id === edge.to)
    expect(target?.ref?.path).toBe('reader.ts')
    expect(target?.ref?.line, edge.label).toBe(hidden ? 2 : 3)
    const drawn = arrows.filter((a) => a.from === drawioCellId(edge.from) && a.label === edge.label)
    expect(
      drawn.map((a) => a.to),
      edge.label,
    ).toEqual([drawioCellId(edge.to)])
    const values = forks.get(edge.from) ?? new Set<boolean>()
    values.add(hidden)
    forks.set(edge.from, values)
  }
  expect(
    [...forks.values()].some((outcomes) => outcomes.size === 2),
    '同一判断须分别指向第 2、3 行',
  ).toBe(true)
  const question =
    '请用两行分别写出 hidden=true => 返回值 和 hidden=false => 返回值，用实际字符串替换返回值。分别引用两个 return 语句的准确起始行。'
  await page.getByRole('textbox', { name: '知识点问题', exact: true }).fill(question)
  await page.getByRole('button', { name: '提交知识点问题' }).click()
  const answer = page
    .getByRole('article')
    .filter({ has: page.getByText(question, { exact: true }) })
    .last()
  const body = answer.locator('.prose')
  await expect(body).toBeVisible({ timeout: 180_000 })
  const text = (await body.innerText()).replace(/[`*'"]/g, '')
  const mappings = [
    ...text.matchAll(
      /^[ \t]*(?:(?:[-•]|\d+[.)、])[ \t]*)?hidden\s*=\s*(true|false)\s*(?:=>|→)\s*(\w+)/gim,
    ),
  ].map((m) => [m[1].toLowerCase(), m[2]])
  expect(mappings.sort()).toEqual([
    ['false', 'read'],
    ['true', 'skip'],
  ])
  for (const [line, expected] of [
    [2, "if (hidden) return 'skip'"],
    [3, "return 'read'"],
  ] as const) {
    await answer
      .getByRole('button', { name: new RegExp('^reader\\.ts:' + line + '(?:–\\d+)?$') })
      .first()
      .click()
    const selected = page.locator('[aria-current="location"]')
    await expect(selected.locator('span')).toHaveText(String(line))
    expect((await selected.innerText()).slice(String(line).length).trim()).toBe(expected)
  }
  await page.getByRole('button', { name: '项目概览', exact: true }).click()
  await station.click()
  await expect(answer).toBeVisible()
  await studio.restart()
  await studio.open()
  await page.getByRole('button', { name: /reader · one/ }).click()
  await expect(answer).toBeVisible({ timeout: 90_000 })
}

test('用测试模型核对分支验收的箭头、回答映射和点击后的源码行', async ({ studio, page }) => {
  await acceptBranchLesson(studio, page, 'fixture / reader')
})
test.describe('真实模型', () => {
  test.use({ liveModel: true })
  test('@live 用已登录的真实模型对照样例源码验收节点追问', async ({ studio, page }) => {
    test.setTimeout(12 * 60_000)
    const model = process.env.CODEMDR_LIVE_MODEL
    if (!model) throw Error('请设置 CODEMDR_LIVE_MODEL 为模型菜单里的完整名称。')
    await acceptBranchLesson(studio, page, model)
  })
})
