import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { materializeIndex, type Repository } from './index.ts'
import type { Records } from '../learning-records/index.ts'

export function graphCommand(args: string[]) {
  const resolve = createRequire(import.meta.url).resolve
  const pkg = '@colbymchenry/codegraph-' + process.platform + '-' + process.arch
  if (process.platform === 'win32')
    return {
      command: resolve(pkg + '/node.exe'),
      args: [
        '--liftoff-only',
        '--disable-warning=ExperimentalWarning',
        '--max-semi-space-size=16',
        resolve(pkg + '/lib/dist/bin/codegraph.js'),
        ...args,
      ],
    }
  return { command: resolve(pkg + '/bin/codegraph'), args }
}
const exec = promisify(execFile)
export type IndexState = {
  status: 'building' | 'ready' | 'error'
  message: string
  indexed?: number
  total?: number
  languages?: string[]
}
export function indexing(home: string, records: Records) {
  const jobs = new Map<string, Promise<void>>()
  const stopping = new AbortController()
  const directory = (repo: Repository) => join(home, 'indexes', repo.id)
  async function cli(cwd: string, args: string[]) {
    const command = graphCommand(args)
    return (
      await exec(command.command, command.args, {
        cwd,
        signal: stopping.signal,
        timeout: 600000,
        maxBuffer: 8 * 1024 * 1024,
        env: { ...process.env, CODEGRAPH_TELEMETRY: '0', CODEGRAPH_NO_DAEMON: '1' },
      })
    ).stdout
  }
  async function build(repo: Repository) {
    const cwd = directory(repo)
    await mkdir(cwd, { recursive: true })
    const total = await materializeIndex(repo, cwd, stopping.signal)
    if (!existsSync(join(cwd, '.codegraph', 'codegraph.db')))
      await cli(cwd, ['init', '--local-only', '--yes'])
    else await cli(cwd, ['index', '--force', '--quiet'])
    const stats = JSON.parse(await cli(cwd, ['status', '--json']))
    if (!stats.initialized) throw Error('索引未能初始化')
    const parsed = Object.values(stats.parsedFilesByLanguage ?? {}).reduce<number>(
      (n, v) => n + Number(v),
      0,
    )
    records.write(repo.id, 'index', {
      status: 'ready',
      message: '索引就绪',
      indexed: parsed,
      total,
      languages: stats.languages ?? [],
    })
  }
  function ensure(
    repo: Repository,
    rebuild = false,
    beforeBuild?: () => Promise<void>,
  ): IndexState {
    const saved = records.read<IndexState | null>(repo.id, 'index', null)
    if (
      !jobs.has(repo.id) &&
      (rebuild ||
        !saved ||
        saved.status === 'building' ||
        (saved.status === 'ready' &&
          !existsSync(join(directory(repo), '.codegraph', 'codegraph.db'))))
    ) {
      const pending: IndexState = { status: 'building', message: '正在建立本地索引' }
      records.write(repo.id, 'index', pending)
      jobs.set(
        repo.id,
        Promise.resolve()
          .then(beforeBuild)
          .then(() => build(repo))
          .catch((e) => {
            if (stopping.signal.aborted) return // Resume persisted building jobs on next startup.
            records.write(repo.id, 'index', {
              status: 'error',
              message: '索引不可用，可继续阅读原文。' + String(e.message).slice(0, 300),
            })
          })
          .finally(() => jobs.delete(repo.id)),
      )
      return pending
    }
    return saved ?? { status: 'building', message: '正在建立本地索引' }
  }
  return {
    directory,
    ensure,
    async close() {
      stopping.abort()
      await Promise.allSettled(jobs.values())
    },
  }
}
export type Indexing = ReturnType<typeof indexing>
