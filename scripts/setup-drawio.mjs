import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { x as extract } from 'tar'
import { drawioDirectory, mcpRevision, viewerRevision } from '../packages/teaching/drawio-paths.ts'

async function download(url, hash, destination) {
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) })
  if (!response.ok) throw Error('下载失败 ' + response.status + ' ' + url)
  const data = Buffer.from(await response.arrayBuffer())
  if (createHash('sha256').update(data).digest('hex') !== hash) throw Error('文件校验失败 ' + url)
  await writeFile(destination, data)
}

if (!existsSync(drawioDirectory)) {
  await mkdir(dirname(drawioDirectory), { recursive: true })
  const staging = await mkdtemp(join(dirname(drawioDirectory), 'install-'))
  try {
    const archive = join(staging, 'mcp.tgz')
    const viewer = join(staging, 'viewer')
    await mkdir(viewer)
    const base = 'https://raw.githubusercontent.com/jgraph/drawio/' + viewerRevision + '/'
    await download(
      'https://codeload.github.com/jgraph/drawio-mcp/tar.gz/' + mcpRevision,
      '2b2579ccdc372cedabf495d5402f99e4b51eeadf204cad5d37c80fe50225a2db',
      archive,
    )
    await extract({
      file: archive,
      cwd: staging,
      strip: 1,
      filter: (path) => ['LICENSE', 'mcp-app-server', 'shared'].includes(path.split('/')[1]),
    })
    await rm(archive)
    await download(
      base + 'src/main/webapp/js/viewer-static.min.js',
      'b17e28a0ba1c598698123eadd2cfeecfd961c1f2678a6ade6f5ddff5f055d5f9',
      join(viewer, 'viewer-static.min.js'),
    )
    await download(
      base + 'LICENSE',
      '43070e2d4e532684de521b885f385d0841030efa2b1a20bafb76133a5e1379c1',
      join(viewer, 'LICENSE'),
    )
    await download(
      base + 'README.md',
      '749486eaa18f4569a45add47b4d1feae09df45044291eec2ce67f0506ef41c51',
      join(viewer, 'README.md'),
    )
    execFileSync(
      process.execPath,
      [process.env.npm_execpath, 'ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'],
      {
        cwd: join(staging, 'mcp-app-server'),
        stdio: 'inherit',
      },
    )
    try {
      await rename(staging, drawioDirectory)
    } catch (error) {
      if (!existsSync(drawioDirectory)) throw error
    }
  } finally {
    await rm(staging, { force: true, recursive: true })
  }
}
