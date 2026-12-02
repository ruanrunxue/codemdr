import { savedDiagram } from '../packages/teaching/diagrams.ts'
import { readLesson, type Route } from './courses.ts'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { Reference, verified, type Grounding, type Ref } from '../packages/teaching/grounding.ts'
import type { Records } from '../packages/learning-records/index.ts'

export type Turn = {
  question: string
  text: string
  refs: Ref[]
  uncertain: boolean
  nodeId?: string
  nodeTitle?: string
}
export function questionRoutes(app: FastifyInstance, ground: Grounding, records: Records) {
  const busy = new Set<string>()
  type Query = { topic?: string }
  function thread(id: string, topic?: string) {
    if (!topic) return 'chat'
    if (
      topic !== 'overview' &&
      !records.read<Route | null>(id, 'route', null)?.topics.some((t) => t.id === topic)
    )
      throw Error('知识点不存在')
    return 'chat:' + topic
  }
  app.get<{ Params: { id: string }; Querystring: Query }>('/api/repos/:id/questions', async (req) =>
    records.read<Turn[]>(records.get(req.params.id).id, thread(req.params.id, req.query.topic), []),
  )
  app.post<{
    Params: { id: string }
    Querystring: Query
    Body: { question: string; node?: string; step?: number }
  }>('/api/repos/:id/questions', async (req) => {
    const repo = records.get(req.params.id),
      key = thread(repo.id, req.query.topic)
    const question = z.string().trim().min(1).max(5000).parse(req.body.question)
    const lock = repo.id + ':' + key
    if (busy.has(lock)) throw Error('正在回答前一个问题')
    busy.add(lock)
    try {
      const history = records.read<Turn[]>(repo.id, key, [])
      const schema = z.object({ text: z.string().min(1), refs: z.array(Reference) })
      const topic = req.query.topic
      const course = topic ? readLesson(records, repo.id, topic) : null
      const diagramKey = topic === 'overview' ? 'architecture' : 'flow:' + topic
      const graph = topic ? await savedDiagram(records, ground, repo, diagramKey) : null
      const node = graph?.nodes.find((n) => n.id === req.body.node)
      const step = graph?.steps?.[Number(req.body.step)]
      const scope = topic
        ? JSON.stringify({
            topic:
              records.read<Route | null>(repo.id, 'route', null)?.topics.find((t) => t.id === topic)
                ?.title ?? '项目概览',
            course,
            node,
            step: step?.node === node?.id ? step : undefined,
          })
        : ''
      const contextHistory = node
        ? history.filter((turn) =>
            turn.nodeId ? turn.nodeId === node.id : turn.nodeTitle === node.title,
          )
        : history
      const data = await ground.ask(
        repo,
        'TASK=ANSWER\n回答问题，给出支撑答案的源码行。当前知识点与所选步骤：' +
          scope +
          '\n历史对话：' +
          JSON.stringify(contextHistory.slice(-8)) +
          '\n本次问题：' +
          question,
        schema,
        question,
      )
      const refs: Ref[] = []
      for (const ref of data.refs) if (await verified(repo, ref)) refs.push(ref)
      const turn = {
        question,
        nodeId: node?.id,
        nodeTitle: node?.title,
        text: data.text,
        refs,
        uncertain: !refs.length || refs.length !== data.refs.length,
      }
      const messages = [...history, turn]
      records.write(repo.id, key, messages)
      return messages
    } finally {
      busy.delete(lock)
    }
  })
}
