import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { openRecords } from '../packages/learning-records/index.ts'
import { verified } from '../packages/teaching/grounding.ts'
import { graphCommand, indexing } from '../packages/workspace/indexing.ts'
import { workspaceImports } from '../packages/workspace/imports.ts'
import { sourceLines } from '../packages/workspace/source-lines.ts'
import { test, expect } from './fixture.ts'

test('恢复模型后重新核对旧图的箭头，并更新可下载的图', async ({ studio, page }) => {
  await studio.open()
  await studio.importRepo()
  const [{ id }] = await (await page.request.get(studio.address + '/api/repos')).json()
  const url = studio.address + '/api/repos/' + id
  const records = openRecords(join(studio.root, 'state'))
  try {
    records.write(id, 'architecture', {
      nodes: ['检查标记', '跳过文件'].map((title, i) => ({
        id: 'n' + i,
        title,
        explanation: title,
        ref: { path: 'reader.ts', line: i + 1 },
      })),
      edges: [
        {
          from: 'n0',
          to: 'n1',
          label: '隐藏',
          uncertain: false,
          ref: { path: 'reader.ts', line: 2 },
          evidence: "if (hidden) return 'skip'",
        },
      ],
      warnings: [],
      steps: [],
      selfCheck: { question: '何时跳过？', answer: '隐藏时。' },
    })
  } finally {
    records.close()
  }
  const readGraph = async () => {
    const response = await page.request.post(url + '/architecture')
    expect(response.ok()).toBe(true)
    return response.json()
  }
  const xml = async () => (await page.request.get(url + '/diagrams/overview')).text()
  expect((await readGraph()).edges[0].uncertain).toBe(true)
  expect(await xml()).toContain('隐藏（待确认）')
  await studio.selectModel()
  expect((await readGraph()).edges[0].uncertain).toBe(false)
  expect(await xml()).toContain('value="隐藏"')
})

test('克隆进行中，后续预览和确认共用同一份下载，失败后可重试', async ({ studio }) => {
  const records = openRecords(join(studio.root, 'import-state'))
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let count = 0
  const imports = workspaceImports(records, async (plan) => {
    count++
    if (count === 1) throw Error('下载中断')
    await gate
    return { ...plan, id: 'shared', sha: 'fixture' }
  })
  try {
    const input = { root: studio.workspace, url: studio.url }
    const destination = imports.plan(input).path
    await expect(imports.confirm({ ...input, destination })).rejects.toThrow('下载中断')
    const first = imports.confirm({ ...input, destination })
    await mkdir(destination, { recursive: true })
    const alias = { ...input, url: input.url.replace(/\.git$/, '') }
    expect(imports.plan(alias).path).toBe(destination)
    const second = imports.confirm({ ...alias, destination })
    expect(imports.plan({ ...input, url: 'https://example.org/two/reader.git' }).path).not.toBe(
      destination,
    )
    release()
    const [a, b] = await Promise.all([first, second])
    expect(b.id).toBe(a.id)
    expect(count).toBe(2)
    expect(records.all()).toHaveLength(1)
  } finally {
    release()
    records.close()
  }
})

test('恢复中断索引时会补齐已有空数据库', async ({ studio }) => {
  const home = join(studio.root, 'recovery')
  const records = openRecords(home)
  const path = join(studio.root, 'upstream')
  const repo = {
    id: 'recover',
    url: studio.url,
    root: studio.workspace,
    name: 'reader',
    path,
    sha: studio.git(path, 'rev-parse', 'HEAD'),
  }
  const indexes = indexing(home, records)
  try {
    const cwd = indexes.directory(repo)
    await mkdir(cwd, { recursive: true })
    const init = graphCommand(['init', '--local-only', '--yes'])
    execFileSync(init.command, init.args, {
      cwd,
      env: { ...process.env, CODEGRAPH_NO_DAEMON: '1', CODEGRAPH_TELEMETRY: '0' },
      stdio: 'pipe',
    })
    records.write(repo.id, 'index', { status: 'building', message: '中断' })
    expect(indexes.ensure(repo).status).toBe('building')
    await expect.poll(() => indexes.ensure(repo).indexed, { timeout: 20000 }).toBeGreaterThan(0)
    expect(indexes.ensure(repo).status).toBe('ready')
  } finally {
    await indexes.close()
    records.close()
  }
})

test('实际 Git 行号、网页跳转和大于 2 MiB 的源码使用相同边界', async ({ studio, page }) => {
  const path = join(studio.root, 'upstream')
  const count = 65536
  await writeFile(
    join(path, 'large.ts'),
    '// 0123456789abcdef0123456789abcdef\n'.repeat(count - 1) + 'export const last = true\n',
  )
  await writeFile(join(path, 'empty.ts'), '')
  studio.git(path, 'add', '.')
  studio.git(path, 'commit', '-qm', 'large and empty files')
  const repo = {
    id: 'r',
    url: studio.url,
    root: studio.workspace,
    name: 'reader',
    path,
    sha: studio.git(path, 'rev-parse', 'HEAD'),
  }
  expect(sourceLines('one\r\n\r\n')).toEqual(['one', ''])
  expect(sourceLines('one')).toEqual(['one'])
  expect(await verified(repo, { path: 'empty.ts', line: 1 })).toBe(false)
  expect(await verified(repo, { path: 'reader.ts', line: 5 })).toBe(false)
  expect(await verified(repo, { path: 'large.ts', line: count })).toBe(true)
  await studio.open()
  await studio.importRepo()
  await page.getByRole('button', { name: '浏览源码' }).click()
  await page.getByRole('button', { name: 'large.ts', exact: true }).click()
  const jump = page.getByLabel('跳转到行')
  await expect(jump).toHaveAttribute('max', String(count))
  await jump.fill(String(count))
  await page.getByRole('button', { name: '跳转', exact: true }).click()
  await expect(page.locator('[aria-current="location"]')).toContainText('export const last = true')
  expect(await page.locator('.code-pane pre > div').count()).toBeLessThanOrEqual(500)
  await page.getByRole('button', { name: 'empty.ts', exact: true }).click()
  await expect(jump).toBeDisabled()
  await expect(page.locator('.code-pane pre > div')).toHaveCount(0)
})

test('课程备用源码摘录与普通摘录共用长度上限', async ({ studio, page }) => {
  const path = join(studio.root, 'upstream')
  studio.git(path, 'mv', 'reader.ts', 'alternate.ts')
  await writeFile(
    join(path, 'alternate.ts'),
    Array.from({ length: 100 }, (_, i) => '// line ' + (i + 1)).join('\n') + '\n',
  )
  studio.git(path, 'commit', '-qam', 'alternate source only')
  await studio.open()
  await studio.selectModel()
  const body = { root: studio.workspace, url: studio.url }
  const plan = await (
    await page.request.post(studio.address + '/api/preview', { data: body })
  ).json()
  const { id } = await (
    await page.request.post(studio.address + '/api/import', {
      data: { ...body, destination: plan.path },
    })
  ).json()
  const records = openRecords(join(studio.root, 'state'))
  const ref = { path: 'alternate.ts', line: 8, end: 90 }
  try {
    records.write(id, 'route', {
      topics: [{ id: 'excerpt', title: '摘录测试', theme: '测试', reason: '测试', ref }],
      order: ['excerpt'],
      goal: '',
    })
  } finally {
    records.close()
  }
  const response = await page.request.post(studio.address + '/api/repos/' + id + '/lessons/excerpt')
  expect(response.ok()).toBe(true)
  const { excerpts } = await response.json()
  expect(excerpts).toHaveLength(1)
  expect(excerpts[0].ref).toEqual({ ...ref, end: 19 })
  expect(excerpts[0].code.split('\n')).toHaveLength(12)
  expect(excerpts[0].code).toContain('// line 19')
  const store = openRecords(join(studio.root, 'state'))
  try {
    const old = { text: '已有讲解', excerpts: [{ ref, code: 'x'.repeat(4500) + '\n后续行' }] }
    store.write(id, 'lesson:excerpt', old)
    const restored = await page.request.post(
      studio.address + '/api/repos/' + id + '/lessons/excerpt',
    )
    expect(restored.ok()).toBe(true)
    const compact = {
      text: old.text,
      excerpts: [{ ref: { ...ref, end: 8 }, code: 'x'.repeat(4000) }],
    }
    expect(await restored.json()).toEqual(compact)
    expect(store.read(id, 'lesson:excerpt', null)).toEqual(compact)
  } finally {
    store.close()
  }
})
