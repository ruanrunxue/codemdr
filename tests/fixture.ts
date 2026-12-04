import { fixtureModel } from './model.ts'
import { test as base, expect } from '@playwright/test'
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
export { expect }
export type Studio = {
  selectModel(label?: string): Promise<void>
  importRepo(): Promise<void>
  workspace: string
  root: string
  url: string
  address: string
  open(): Promise<void>
  restart(): Promise<void>
  stopFixtureModel(): void
  git(cwd: string, ...args: string[]): string
}
export const test = base.extend<{ studio: Studio; liveModel: boolean }>({
  liveModel: [false, { option: true }],
  studio: async ({ page, liveModel }, use) => {
    const root = await mkdtemp(join(tmpdir(), 'codemdr-test-'))
    const piDir = liveModel ? process.env.CODEMDR_LIVE_PI_DIR : join(root, 'state', 'pi')
    if (!piDir) throw Error('需要提供真实 Pi 配置目录')
    const closeModel = liveModel ? () => {} : await fixtureModel(root)
    const source = join(root, 'upstream')
    await mkdir(source)
    const git = (cwd: string, ...args: string[]) =>
      execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim()
    git(source, 'init', '-q', '-b', 'trunk')
    git(source, 'config', 'user.name', 'Test')
    git(source, 'config', 'user.email', 'test@example.org')
    await writeFile(join(source, 'README.md'), '# Reader\nRead and skip files.\n')
    git(source, 'add', '.')
    git(source, 'commit', '-qm', 'first')
    git(source, 'branch', 'side')
    await writeFile(
      join(source, 'reader.ts'),
      "export function read(hidden: boolean) {\n  if (hidden) return 'skip'\n  return 'read'\n}\n",
    )
    git(source, 'add', '.')
    git(source, 'commit', '-qm', 'branch')
    const url = 'https://example.org/one/reader.git'
    let child: ChildProcess | undefined
    const stop = async () => {
      if (child && child.exitCode === null && !child.signalCode) {
        const closed = once(child, 'close')
        child.kill()
        await closed
      }
    }
    const studio: Studio = {
      root,
      stopFixtureModel: closeModel,
      workspace: join(root, 'workspace'),
      url,
      git,
      address: '',
      selectModel: async (label = 'fixture / reader') => {
        await page.getByRole('button', { name: '教学模型', exact: true }).click()
        await page.getByLabel('可用模型').selectOption({ label })
        await page.getByRole('button', { name: '使用此模型' }).click()
        await expect(page.getByRole('dialog')).toBeHidden()
      },
      importRepo: async () => {
        await page.getByLabel('仓库链接').fill(url)
        await page.getByRole('button', { name: '预览下载位置' }).click()
        await page.getByLabel('工作区目录').fill(studio.workspace)
        await page.getByRole('button', { name: /确认下载|打开已有仓库/ }).click()
        await expect(page.getByRole('heading', { name: 'reader', exact: true })).toBeVisible()
      },
      open: async () => {
        await page.goto(studio.address)
      },
      restart: async () => {
        await stop()
        child = spawn(process.execPath, ['server/main.ts'], {
          env: {
            ...process.env,
            PI_CODING_AGENT_DIR: piDir,
            CODEMDR_HOME: join(root, 'state'),
            PORT: '0',
            GIT_CONFIG_COUNT: '2',
            GIT_CONFIG_KEY_0: 'url.' + pathToFileURL(source).href + '.insteadOf',
            GIT_CONFIG_VALUE_0: url,
            GIT_CONFIG_KEY_1: 'url.' + pathToFileURL(source).href + '.insteadOf',
            GIT_CONFIG_VALUE_1: 'https://example.org/two/reader.git',
          },
          stdio: ['ignore', 'pipe', 'pipe'],
        })
        const started = child
        studio.address = await new Promise<string>((resolve, reject) => {
          let logs = ''
          started.stdout!.on('data', (chunk) => {
            logs += chunk
            const url = logs.match(/http:\/\/127\.0\.0\.1:\d+/)
            if (url) resolve(url[0])
          })
          started.stderr!.on('data', (chunk) => {
            logs += chunk
          })
          started.once('exit', () => reject(new Error('Application exited: ' + logs)))
          started.once('error', reject)
        })
      },
    }
    try {
      await studio.restart()
      await use(studio)
    } finally {
      closeModel()
      await stop()
      await rm(root, { recursive: true, force: true })
    }
  },
})
