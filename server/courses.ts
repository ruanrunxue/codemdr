import { diagram, savedDiagram } from '../packages/teaching/diagrams.ts'
import type { FastifyInstance } from 'fastify'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  Reference,
  referenceReader,
  verified,
  type Ref,
  type Grounding,
} from '../packages/teaching/grounding.ts'
import type { Records } from '../packages/learning-records/index.ts'
import type { Repository } from '../packages/workspace/index.ts'

const TopicInput = z.object({
  title: z.string().min(1),
  theme: z.string().min(1),
  reason: z.string().min(1),
  ref: Reference,
})
export type Topic = { id: string; title: string; theme: string; reason: string; ref: Ref | null }
export type Route = { topics: Topic[]; order: string[]; goal: string }
export type Lesson = { text: string; excerpts: { ref: Ref; code: string }[] }
function boundedExcerpt(ref: Ref, text: string) {
  const lines = text.slice(0, 4000).split(/\r?\n/, 12)
  const end = ref.line + lines.length - 1
  return { ref: ref.end === undefined ? ref : { ...ref, end }, code: lines.join('\n') }
}

export function readLesson(records: Records, id: string, topic: string) {
  const key = 'lesson:' + topic
  const lesson = records.read<Lesson | null>(id, key, null)
  if (!lesson) return null
  const excerpts = lesson.excerpts.map(({ ref, code }) => boundedExcerpt(ref, code))
  if (
    excerpts.some(
      (e, i) => e.code !== lesson.excerpts[i].code || e.ref.end !== lesson.excerpts[i].ref.end,
    )
  ) {
    lesson.excerpts = excerpts
    records.write(id, key, lesson)
  }
  return lesson
}
export type Progress = { current: string; visited: string[] }
export const startProgress: Progress = { current: 'overview', visited: ['overview'] }
export function courseRoutes(app: FastifyInstance, ground: Grounding, records: Records) {
  async function plan(repo: Repository) {
    return records.generate<Route>(repo.id, 'route', async () => {
      const result = await ground.ask(
        repo,
        'TASK=ROUTE\n根据仓库安排若干后续知识点，第一课项目概览由平台提供。按推荐顺序输出，每站标题是具体问题，给出主题、理由、源码入口。',
        z.object({ topics: z.array(TopicInput).min(1).max(24) }),
        repo.name,
      )
      const topics: Topic[] = [
        {
          id: 'overview',
          title: '项目概览',
          theme: '入门',
          reason: '先了解项目用途和主要模块。',
          ref: null,
        },
      ]
      for (const t of result.topics) {
        if (t.title === '项目概览') continue
        let ref = t.ref
        if (!(await verified(repo, ref))) {
          const fix = await ground.ask(
            repo,
            'TASK=FIX_REFERENCE\n核对这节课的源码入口：' + JSON.stringify(t),
            z.object({ ref: Reference.nullable() }),
            t.title,
          )
          if (!fix.ref || !(await verified(repo, fix.ref))) continue
          ref = fix.ref
        }
        topics.push({ ...t, id: randomUUID(), ref })
      }
      if (topics.length === 1) throw Error('未能核实推荐课程的源码入口，请重试')
      return { topics, order: topics.map((t) => t.id), goal: '' }
    })
  }
  app.post<{ Params: { id: string } }>('/api/repos/:id/route', async (r) => {
    const repo = records.get(r.params.id)
    return { route: await plan(repo), progress: records.read(repo.id, 'progress', startProgress) }
  })
  app.post<{ Params: { id: string }; Body: { goal: string } }>(
    '/api/repos/:id/route/goal',
    async (req) => {
      const repo = records.get(req.params.id),
        goal = z.string().trim().min(1).max(2000).parse(req.body.goal)
      const route = await plan(repo),
        progress = records.read(repo.id, 'progress', startProgress)
      const preserved = (p: Progress) =>
        route.order.filter((id) => id === p.current || p.visited.includes(id))
      const fixed = preserved(progress)
      const upcoming = route.order
        .filter((id) => !fixed.includes(id))
        .map((id) => route.topics.find((t) => t.id === id)!)
      if (!upcoming.length) throw Error('已读完所有知识点')
      const response = await ground.ask(
        repo,
        'TASK=REPLAN\n学习目标：' +
          goal +
          '。按新目标排列以下未学知识点。index 从 1 开始，每个出现一次。说明理由，引用源码。' +
          JSON.stringify(upcoming),
        z.object({
          stations: z.array(
            z.object({ index: z.number().int().min(1), reason: z.string().min(1), ref: Reference }),
          ),
        }),
        goal,
      )
      const indices = response.stations.map((x) => x.index)
      if (
        indices.length !== upcoming.length ||
        new Set(indices).size !== upcoming.length ||
        indices.some((i) => i > upcoming.length)
      )
        throw Error('Pi 给出的路线包含遗漏或重复的知识点，请重试')
      const replacements = new Map<string, Topic>()
      for (const station of response.stations) {
        const old = upcoming[station.index - 1]
        if (!(await verified(repo, station.ref)))
          throw Error('新的推荐理由未能找到源码依据，请重试')
        replacements.set(old.id, { ...old, reason: station.reason, ref: station.ref })
      }
      if (
        JSON.stringify(records.read(repo.id, 'route', null)) !== JSON.stringify(route) ||
        JSON.stringify(preserved(records.read(repo.id, 'progress', startProgress))) !==
          JSON.stringify(fixed)
      )
        throw Error('学习进度已变化，请重新调整路线')
      const updated = {
        goal,
        topics: route.topics.map((t) => replacements.get(t.id) ?? t),
        order: [...fixed, ...replacements.keys()],
      }
      records.write(repo.id, 'route', updated)
      return updated
    },
  )
  app.post<{ Params: { id: string; topic: string } }>(
    '/api/repos/:id/lessons/:topic/flow',
    async (req) => {
      const repo = records.get(req.params.id),
        id = req.params.topic
      const topic = (await plan(repo)).topics.find((t) => t.id === id)
      if (!topic || id === 'overview') throw Error('请选择一个源码知识点')
      return savedDiagram(records, ground, repo, 'flow:' + id, () =>
        diagram(
          ground,
          repo,
          'TASK=FLOW\n为这个知识点生成静态流程图，明确分支条件、每个去向及箭头方向，steps 是依次聚焦的节点和讲解。运行配置决定的关系标待确认。' +
            JSON.stringify(topic),
          topic.title,
        ),
      )
    },
  )
  app.post<{ Params: { id: string; topic: string } }>(
    '/api/repos/:id/lessons/:topic',
    async (r) => {
      const repo = records.get(r.params.id)
      const route = await plan(repo)
      const topic = route.topics.find((t) => t.id === r.params.topic)
      if (!topic) throw Error('知识点不存在')
      const progress = records.read(repo.id, 'progress', startProgress)
      records.write(repo.id, 'progress', { ...progress, current: topic.id })
      if (topic.id === 'overview') return { text: '', excerpts: [] }
      const lesson =
        readLesson(records, repo.id, topic.id) ??
        (await records.generate<Lesson>(repo.id, 'lesson:' + topic.id, async () => {
          const result = await ground.ask(
            repo,
            'TASK=LESSON\n从使用者熟悉的情形解释这个知识点，配少量关键源码。' +
              JSON.stringify(topic),
            z.object({ text: z.string().min(1), refs: z.array(Reference).min(1).max(8) }),
            topic.title,
          )
          const excerpts: Lesson['excerpts'] = []
          const read = referenceReader(repo)
          async function addExcerpt(ref: Ref) {
            const lines = await read(ref, 12)
            if (lines) excerpts.push(boundedExcerpt(ref, lines.join('\n')))
          }
          for (const ref of result.refs) await addExcerpt(ref)
          if (!excerpts.length && topic.ref) await addExcerpt(topic.ref)
          if (!excerpts.length) throw Error('课程未能提供可核对的源码，请重试')
          return { text: result.text, excerpts }
        }))
      const latest = records.read(repo.id, 'progress', startProgress)
      records.write(repo.id, 'progress', {
        ...latest,
        visited: [...new Set([...latest.visited, topic.id])],
      })
      return lesson
    },
  )
}
