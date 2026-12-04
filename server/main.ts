import { learningLibrary } from './library.ts'
import { bookRoutes } from './books.ts'
import { courseRoutes } from './courses.ts'
import { diagram, savedDiagram } from '../packages/teaching/diagrams.ts'
import { drawioXml } from '../packages/teaching/drawio.ts'
import { drawioDirectory } from '../packages/teaching/drawio-paths.ts'
import { grounding } from '../packages/teaching/grounding.ts'
import { questionRoutes } from './questions.ts'
import { indexing } from '../packages/workspace/indexing.ts'
import { teachingModel } from '../packages/teaching/model.ts'
import { modelRoutes } from './model-routes.ts'
import Fastify from 'fastify'
import staticFiles from '@fastify/static'
import { workspaceImports } from '../packages/workspace/imports.ts'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openRecords } from '../packages/learning-records/index.ts'
import { files, source, type ImportRequest } from '../packages/workspace/index.ts'

const home = process.env.CODEMDR_HOME || join(homedir(), '.codemdr')
const records = openRecords(home)
const app = Fastify({ forceCloseConnections: true })
app.addHook('onRequest', async (request, reply) => {
  const host = request.headers.host || ''
  const origin = request.headers.origin
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) || (origin && origin !== 'http://' + host))
    return reply.code(403).send({ message: '请从本机应用打开此页面' })
})
app.setErrorHandler((error: Error, _req, reply) => reply.code(400).send({ message: error.message }))
const indexes = indexing(home, records)
const teacher = teachingModel(home, records)
const ground = grounding(teacher, indexes)
courseRoutes(app, ground, records)
bookRoutes(app, ground, records)
questionRoutes(app, ground, records)
modelRoutes(app, teacher, records)
app.get('/api/config', async () => ({ root: join(homedir(), 'codemdr-workspace') }))
app.get<{ Querystring: { q?: string } }>('/api/search/chats', async (req) =>
  records.searchChats(String(req.query.q ?? '').trim()),
)
app.get('/api/library', async () => learningLibrary(records))
app.get('/api/repos', async () => records.all())
const imports = workspaceImports(records)
app.post<{ Body: ImportRequest }>('/api/preview', async (req) => imports.plan(req.body))
app.post<{ Body: ImportRequest }>('/api/import', async (req) => {
  const repo = await imports.confirm(req.body)
  indexes.ensure(repo)
  return repo
})
app.get<{ Params: { id: string } }>('/api/repos/:id/files', (req) =>
  files(records.get(req.params.id)),
)
app.get<{ Params: { id: string }; Querystring: { path: string } }>(
  '/api/repos/:id/source',
  async (req) => ({ text: await source(records.get(req.params.id), req.query.path) }),
)
app.get<{ Params: { id: string } }>('/api/repos/:id/index', async (req) =>
  indexes.ensure(records.get(req.params.id)),
)
app.post<{ Params: { id: string } }>('/api/repos/:id/index', async (req) =>
  indexes.ensure(records.get(req.params.id), true, () => ground.disconnect(req.params.id)),
)
app.post<{ Params: { id: string } }>('/api/repos/:id/architecture', async (req) => {
  const repo = records.get(req.params.id)
  return savedDiagram(records, ground, repo, 'architecture', () =>
    diagram(
      ground,
      repo,
      'TASK=ARCHITECTURE\n概览第一课，用一张图说明一次典型使用中各主要模块如何配合，附一道自测。',
      repo.name,
    ),
  )
})
app.get<{ Params: { id: string; topic: string } }>(
  '/api/repos/:id/diagrams/:topic',
  async (req, reply) => {
    const { id, topic } = req.params
    const key = topic === 'overview' ? 'architecture' : 'flow:' + topic
    const graph = await savedDiagram(records, ground, records.get(id), key)
    if (!graph) return reply.code(404).send({ message: '请先打开这节课的图' })
    const xml = graph.directionCheckPending
      ? await drawioXml(graph)
      : await records.generate(id, 'drawio:v2:' + key, () => drawioXml(graph))
    return reply.type('application/xml; charset=utf-8').send(xml)
  },
)
await app.register(staticFiles, {
  root: join(drawioDirectory, 'viewer'),
  prefix: '/drawio-assets/',
  decorateReply: false,
})
await app.register(staticFiles, { root: fileURLToPath(new URL('../dist', import.meta.url)) })
app.addHook('onClose', async () => {
  await ground.close()
  await indexes.close()
  records.close()
})
async function shutdown() {
  teacher.close()
  await app.close()
  process.exit(0)
}
process.once('SIGTERM', () => void shutdown())
process.once('SIGINT', () => void shutdown())
console.log(await app.listen({ port: Number(process.env.PORT ?? 4173), host: '127.0.0.1' }))
