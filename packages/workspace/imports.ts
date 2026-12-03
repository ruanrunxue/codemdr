import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import type { Records } from '../learning-records/index.ts'
import { preview, download, type ImportRequest, type Repository } from './index.ts'

export function workspaceImports(records: Records, clone = download) {
  const pending = new Map<string, { path: string; result: Promise<Repository> }>()
  const identity = (url: string) => url.replace(/\/+$/, '').replace(/\.git$/, '')
  const key = (plan: ReturnType<typeof preview>) => JSON.stringify([plan.root, identity(plan.url)])

  function plan(input: ImportRequest) {
    const target = preview(input)
    const active = pending.get(key(target))
    if (active) return { ...target, path: active.path, previous: undefined }
    const known = records.all()
    const previous = known.find((r) => key(r) === key(target))
    if (previous)
      return {
        ...target,
        url: previous.url,
        path: previous.path,
        previous: existsSync(previous.path) ? previous : undefined,
      }
    const occupied = new Set([...known, ...pending.values()].map((r) => r.path))
    const suffix = createHash('sha256').update(target.url).digest('hex').slice(0, 8)
    let path = target.path
    for (let i = 0; existsSync(path) || occupied.has(path); i++)
      path = target.path + '-' + suffix + (i ? '-' + i : '')
    return { ...target, path, previous: undefined }
  }

  async function confirm(input: ImportRequest) {
    const { previous, ...target } = plan(input)
    if (target.path !== input.destination) throw Error('请重新确认下载位置')
    if (previous) return previous
    const id = key(target)
    const active = pending.get(id)
    if (active) return active.result
    const result = clone(target)
      .then((repo) => records.save(repo))
      .finally(() => pending.delete(id))
    pending.set(id, { path: target.path, result })
    return result
  }
  return { plan, confirm }
}
