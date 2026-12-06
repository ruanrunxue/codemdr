import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { defineTool } from '@earendil-works/pi-coding-agent'
import { Type } from 'typebox'
import { z } from 'zod'
import { graphCommand, type Indexing } from '../workspace/indexing.ts'
import { source, type Repository } from '../workspace/index.ts'
import { sourceLines } from '../workspace/source-lines.ts'
import type { GenerationOptions, Teacher } from './model.ts'

export const Reference = z.object({
  path: z.string().min(1),
  line: z.number().int().min(1),
  end: z.number().int().min(1).optional(),
})
export type Ref = z.infer<typeof Reference>
// A lesson typically cites several lines of the same blob. Keep one file per
// operation so repeated checks share the Git read without retaining a whole repo.
export function referenceReader(repo: Repository) {
  let previous: { path: string; lines: Promise<string[]> } | undefined
  return async (ref: Ref, maxLines?: number) => {
    try {
      if (previous?.path !== ref.path)
        previous = { path: ref.path, lines: source(repo, ref.path).then(sourceLines) }
      const lines = await previous.lines
      const end = ref.end ?? ref.line
      if (
        !Number.isInteger(ref.line) ||
        !Number.isInteger(end) ||
        ref.line < 1 ||
        end < ref.line ||
        end > lines.length
      )
        return null
      return lines.slice(ref.line - 1, Math.min(end, ref.line - 1 + (maxLines ?? lines.length)))
    } catch {
      return null
    }
  }
}
export async function verified(repo: Repository, ref: Ref) {
  return (await referenceReader(repo)(ref, 1)) !== null
}
export function grounding(teacher: Teacher, indexes: Indexing) {
  let shuttingDown = false
  const idle = new Map<string, ReturnType<typeof setTimeout>>()
  const clients = new Map<string, Promise<Client>>()
  async function connect(repo: Repository) {
    const cwd = indexes.directory(repo)
    const client = new Client({ name: 'codemdr', version: '0.1.0' })
    const launch = graphCommand(['serve', '--mcp', '--path', cwd, '--no-watch', '--no-telemetry'])
    const transport = new StdioClientTransport({
      ...launch,
      cwd,
      env: { CODEGRAPH_NO_DAEMON: '1', CODEGRAPH_TELEMETRY: '0' },
      stderr: 'ignore',
    })
    await client.connect(transport)
    client.onclose = () => {
      const active = clients.get(repo.id)
      if (active)
        void active
          .then((c) => {
            if (c === client && clients.get(repo.id) === active) clients.delete(repo.id)
          })
          .catch(() => {})
    }
    return client
  }
  async function explore(repo: Repository, query: string) {
    if (shuttingDown || indexes.ensure(repo).status !== 'ready') throw Error('索引暂不可用')
    clearTimeout(idle.get(repo.id))
    let pending = clients.get(repo.id)
    if (!pending) {
      pending = connect(repo).catch((e) => {
        clients.delete(repo.id)
        throw e
      })
      clients.set(repo.id, pending)
    }
    const result = await (
      await pending
    ).callTool({
      name: 'codegraph_explore',
      arguments: { query, maxFiles: 5, projectPath: indexes.directory(repo) },
    })
    if (result.isError) throw Error('CodeGraph 未能定位相关代码')
    idle.set(repo.id, setTimeout(() => void disconnect(repo.id), 30000).unref())
    return JSON.stringify(result.content).slice(0, 18000)
  }
  async function ask<T>(
    repo: Repository,
    instruction: string,
    schema: z.ZodType<T>,
    query: string,
    options?: GenerationOptions,
  ) {
    teacher.selectedModel()
    const state = indexes.ensure(repo)
    const hasGraph = state.status === 'ready' && Boolean(state.indexed)
    const tool = defineTool({
      name: 'codegraph_explore',
      label: '查询本地代码索引',
      description: 'Explore local symbols and relationships by file or symbol name.',
      parameters: Type.Object({ query: Type.String() }),
      async execute(_id, { query }) {
        return { content: [{ type: 'text', text: await explore(repo, query) }], details: {} }
      },
    })
    let context = hasGraph
      ? '可按需查询代码索引，以当前提交原文为准。'
      : '索引覆盖不足，请用原文核对。'
    if (hasGraph && !options?.sourceFiles?.length)
      try {
        context = await explore(repo, query)
      } catch {
        /* Use the snapshot tools when MCP is unavailable. */
      }
    const prompt =
      instruction +
      '\n本地索引线索：' +
      context +
      '\n只输出符合以下 JSON Schema 的 JSON。文件引用从 1 行开始。\n' +
      JSON.stringify(z.toJSONSchema(schema))
    let reason = ''
    for (let attempt = 0; attempt < 2; attempt++) {
      const raw = await teacher.generate(repo, prompt + reason, hasGraph ? [tool] : [], options)
      try {
        return schema.parse(
          JSON.parse(
            raw
              .trim()
              .replace(/^\x60\x60\x60(?:json)?\s*/i, '')
              .replace(/\s*\x60\x60\x60$/, ''),
          ),
        )
      } catch (error) {
        reason = '\n上次输出无法解析，请重新生成符合上面结构的 JSON。'
        if (options && error instanceof z.ZodError) {
          reason += error.issues
            .slice(0, 4)
            .map((e) => '\n' + e.path.join('.') + '：' + e.message)
            .join('')
        }
      }
    }
    throw Error('Pi 返回的课程格式有误，请重试')
  }
  async function disconnect(id: string) {
    clearTimeout(idle.get(id))
    idle.delete(id)
    const pending = clients.get(id)
    clients.delete(id)
    if (pending) await pending.then((client) => client.close()).catch(() => {})
  }
  return {
    ask,
    disconnect,
    async close() {
      shuttingDown = true
      await Promise.allSettled([...clients.keys()].map(disconnect))
    },
  }
}
export type Grounding = ReturnType<typeof grounding>
