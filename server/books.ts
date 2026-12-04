import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Records } from '../packages/learning-records/index.ts'
import { files } from '../packages/workspace/index.ts'
import { bookWriting } from '../packages/teaching/model.ts'
import type { Grounding } from '../packages/teaching/grounding.ts'

const text = z.string().trim().min(1)
const chapter = z.object({
  title: text,
  goal: text.describe('作者撰写本章的目标'),
  sections: z.array(text.describe('读者在目录中看到的简短技术标题，如「接口与返回值」')).min(1),
})
const outlineSchema = z.object({
  title: text,
  parts: z.array(z.object({ title: text, chapters: z.array(chapter).min(1) })).min(2),
})
const goals = z.array(text).min(1)
const designSchema = z.object({
  bigIdeas: goals,
  understandings: goals,
  questions: goals,
  transfer: goals,
  objectives: goals,
})
const planSchema = outlineSchema.extend({ design: designSchema })

export type SourceBook = {
  sha: string
  outline: z.infer<typeof outlineSchema>
  overview: { title: string; sections: { title: string; body: string }[] }[]
}

export function bookRoutes(app: FastifyInstance, ground: Grounding, records: Records) {
  app.post<{ Params: { id: string } }>('/api/repos/:id/book', async (req): Promise<SourceBook> => {
    const repo = records.get(req.params.id)
    const key = 'book:v1:' + repo.sha
    const outline = await records.generate(repo.id, key + ':outline', async () => {
      const project = await records.generate(repo.id, key + ':init', async () => {
        const tracked = new Set(await files(repo))
        return ground.ask(
          repo,
          'TASK=BOOK_INIT\n为这个提交初始化一本中文源码书。返回具体的技术主题 subject、读者起点 audience 和作为书稿依据的真实文件路径 sources。对象为会编程但初次接触本仓库的人。优先选择说明、入口与关键实现。',
          z.object({
            subject: text,
            audience: text,
            sources: z.array(text).min(1).refine((paths) => paths.every((p) => tracked.has(p))),
          }),
          repo.name,
          bookWriting('init'),
        )
      })
      return ground.ask(
        repo,
        'TASK=BOOK_OUTLINE\n为当前提交编写整本源码书的书名和篇、章、节目录。每章附一个具体的阅读目标。按工程规模编排，只有一个实现文件时总览只需一章。第一篇为工程与架构总览，后续为源码分析，有合适的综合任务时增设实战篇。篇、章、节标题只写技术对象或机制的名称。把「介绍」「展示」「说明」等写作指令放在章目标里。标题不含编号。design 保存逆向设计的五项预期结果：大概念、持久理解、核心问题、迁移目标、可核查的学习目标。\n教材项目：' +
          JSON.stringify(project),
        planSchema,
        repo.name,
        bookWriting('outline'),
      )
    })
    const overview: SourceBook['overview'] = []
    for (const [index, chapter] of outline.parts[0].chapters.entries()) {
      const { sections } = await records.generate(repo.id, key + ':overview:' + index, () =>
        ground.ask(
          repo,
          'TASK=BOOK_OVERVIEW\n' +
            `本章：第 1 篇第 ${index + 1} 章《${chapter.title}》。本章目标：${chapter.goal}。\n` +
            '只写本章，按本章节名顺序返回每节的 Markdown 正文。标题由界面呈现。用当前提交中的文件与实现核对工程位置、职责和关系。\n全书目录：' +
            JSON.stringify(outline),
          z.object({ sections: z.array(text).length(chapter.sections.length) }),
          chapter.title,
          bookWriting('chapter'),
        ),
      )
      overview.push({
        title: chapter.title,
        sections: chapter.sections.map((title, i) => ({ title, body: sections[i] })),
      })
    }
    return { sha: repo.sha, outline: { title: outline.title, parts: outline.parts }, overview }
  })
}
