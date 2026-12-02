import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { isAbsolute, join, resolve } from 'node:path'
import { mkdir, rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'

const run = promisify(execFile)
export type Repository = { id: string; url: string; root: string; path: string; name: string; sha: string }
export type ImportRequest = { url: string; root: string; destination?: string }
export function preview(input: ImportRequest) {
  const url = new URL(input.url)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw Error('请输入公开的 HTTP 或 HTTPS 仓库链接')
  if (!isAbsolute(input.root)) throw Error('请输入工作区的绝对路径')
  const name = decodeURIComponent(url.pathname.replace(/\/+$/, '').split('/').pop() || '').replace(/\.git$/, '')
  if (!name || name.startsWith('.') || /[\/\\:\x00-\x1f]/u.test(name)) throw Error('无效的仓库名称')
  const root = resolve(input.root)
  return {url: url.href, root, name, path: join(root, name)}
}
async function git(args: string[], timeout = 30000) {
  const {stdout} = await run('git', args, {timeout,maxBuffer:32*1024*1024,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GIT_LFS_SKIP_SMUDGE:'1'}})
  return stdout
}
export async function download(plan: ReturnType<typeof preview>): Promise<Repository> {
  await mkdir(plan.root,{recursive:true})
  await mkdir(plan.path)
  try {
    await git(['clone','--single-branch','--depth','1','--no-tags','--',plan.url,plan.path], 300000)
    const sha = (await git(['-C',plan.path,'rev-parse','HEAD'])).trim()
    return {...plan,sha,id:randomUUID()}
  } catch (error) {
    await rm(plan.path,{recursive:true,force:true})
    throw error
  }
}
export async function files(repo: Repository) {
  const tree = await git(['-C',repo.path,'ls-tree','-rz','--full-tree',repo.sha])
  return tree.split('\0').flatMap(record => {
    const match = /^(100(?:644|755)) blob [0-9a-f]+\t([\s\S]+)$/.exec(record)
    return match ? [match[2]] : []
  })
}
export async function source(repo:Repository, path:string) {
  if (!(await files(repo)).includes(path)) throw Error('当前提交中找不到这个文件')
  const object = repo.sha+':'+path
  const size = Number(await git(['-C',repo.path,'cat-file','-s',object]))
  if (size > 2*1024*1024) throw Error('文件超过 2 MiB，暂不支持在线阅读')
  const value = await git(['-C',repo.path,'cat-file','blob',object])
  if(value.includes('\0')) throw Error('请选择文本文件')
  return value
}
