import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { mkdir, rm, writeFile, rename } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'

const run = promisify(execFile)
const maxSourceBytes = 4 * 1024 * 1024
export type Repository = {
  id: string
  url: string
  root: string
  path: string
  name: string
  sha: string
}
export type ImportRequest = { url: string; root: string; destination?: string }
export function preview(input: ImportRequest) {
  const url = new URL(input.url)
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error('请输入公开的 HTTP 或 HTTPS 仓库链接')
  if (!isAbsolute(input.root)) throw Error('请输入工作区的绝对路径')
  const name = decodeURIComponent(url.pathname.replace(/\/+$/, '').split('/').pop() || '').replace(
    /\.git$/,
    '',
  )
  if (!name || name.startsWith('.') || /[\/\\:\x00-\x1f]/u.test(name)) throw Error('无效的仓库名称')
  const root = resolve(input.root)
  return { url: url.href, root, name, path: join(root, name) }
}
async function git(args: string[], timeout = 30000) {
  const { stdout } = await run('git', args, {
    timeout,
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_LFS_SKIP_SMUDGE: '1' },
  })
  return stdout
}
export async function download(plan: ReturnType<typeof preview>): Promise<Repository> {
  await mkdir(plan.root, { recursive: true })
  await mkdir(plan.path)
  try {
    await git(
      ['clone', '--single-branch', '--depth', '1', '--no-tags', '--', plan.url, plan.path],
      300000,
    )
    const sha = (await git(['-C', plan.path, 'rev-parse', 'HEAD'])).trim()
    return { ...plan, sha, id: randomUUID() }
  } catch (error) {
    await rm(plan.path, { recursive: true, force: true })
    throw error
  }
}
async function entries(repo: Repository) {
  const tree = await git(['-C', repo.path, 'ls-tree', '-rlz', '--full-tree', repo.sha])
  return tree.split('\0').flatMap((record) => {
    const match = /^100(?:644|755) blob ([0-9a-f]+) +([0-9]+)\t([\s\S]+)$/.exec(record)
    return match ? [{ hash: match[1], size: Number(match[2]), path: match[3] }] : []
  })
}
export async function files(repo: Repository) {
  return (await entries(repo)).map((entry) => entry.path)
}
export async function materializeIndex(repo: Repository, cwd: string, signal: AbortSignal) {
  const all = await entries(repo)
  type Entry = (typeof all)[number]
  async function writeBatch(batch: Entry[], size: number) {
    signal.throwIfAborted()
    const data = await new Promise<Buffer>((resolve, reject) => {
      const child = execFile(
        'git',
        ['-C', repo.path, 'cat-file', '--batch'],
        { encoding: 'buffer', signal, maxBuffer: size + batch.length * 120, timeout: 60000 },
        (e, out) => (e ? reject(e) : resolve(out)),
      )
      child.stdin!.on('error', reject)
      child.stdin!.end(batch.map((entry) => entry.hash).join('\n') + '\n')
    })
    let offset = 0
    for (const entry of batch) {
      const headerEnd = data.indexOf(10, offset)
      if (data.toString('ascii', offset, headerEnd) !== entry.hash + ' blob ' + entry.size)
        throw Error('源码快照与 Git 对象不一致')
      const target = join(cwd, entry.path)
      await mkdir(dirname(target), { recursive: true })
      const temp = join(dirname(target), '.codemdr-' + randomUUID())
      offset = headerEnd + 1
      await writeFile(temp, data.subarray(offset, offset + entry.size), { flag: 'wx' })
      await rename(temp, target)
      offset += entry.size + 1
    }
  }
  let batch: Entry[] = [],
    size = 0
  for (const entry of all) {
    // CodeGraph's default maximum file size is 4 MiB. Keep its own storage outside the source snapshot.
    if (
      entry.size > maxSourceBytes ||
      entry.path.split('/').some((segment) => segment === '.codegraph' || segment === '.git')
    )
      continue
    if (batch.length && (batch.length === 128 || size + entry.size > 16 * 1024 * 1024)) {
      await writeBatch(batch, size)
      batch = []
      size = 0
    }
    batch.push(entry)
    size += entry.size
  }
  if (batch.length) await writeBatch(batch, size)
  return all.length
}
export async function source(repo: Repository, path: string) {
  if (!(await files(repo)).includes(path)) throw Error('当前提交中找不到这个文件')
  const object = repo.sha + ':' + path
  const size = Number(await git(['-C', repo.path, 'cat-file', '-s', object]))
  if (size > maxSourceBytes) throw Error('文件超过 4 MiB，暂不支持在线阅读')
  const value = await git(['-C', repo.path, 'cat-file', 'blob', object])
  if (value.includes('\0')) throw Error('请选择文本文件')
  return value
}

export async function searchSource(repo: Repository, query: string) {
  try {
    const text = await git([
      '-C',
      repo.path,
      'grep',
      '-n',
      '-I',
      '-F',
      '--no-textconv',
      '-m',
      '5',
      '-e',
      query,
      repo.sha,
      '--',
    ])
    return text.replaceAll(repo.sha + ':', '').slice(0, 16000)
  } catch (e) {
    const failure = e as { code?: number | string; stdout?: string }
    if (failure.code === 1) return '没有匹配的源码'
    if (failure.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER')
      return String(failure.stdout).slice(0, 16000)
    throw e
  }
}
