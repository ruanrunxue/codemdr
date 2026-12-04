import type { FastifyInstance } from 'fastify'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import type { Records } from '../packages/learning-records/index.ts'
import type { Grounding } from '../packages/teaching/grounding.ts'

const text = z.string().trim().min(1)
const chapter = z.object({ title: text, sections: z.array(text).min(1) })
const outlineSchema = z.object({
  title: text,
  parts: z.array(z.object({ title: text, chapters: z.array(chapter).min(1) })).min(2),
})
export type SourceBook = {
  sha: string
  outline: z.infer<typeof outlineSchema>
  overview: string[][]
}

const writingSkills = ['textbook-chapter', 'tech-doc-style-chinese'].map((name) =>
  fileURLToPath(new URL('../packages/teaching/skills/' + name + '/SKILL.md', import.meta.url)),
)

export function bookRoutes(app: FastifyInstance, ground: Grounding, records: Records) {
  app.post<{ Params: { id: string } }>('/api/repos/:id/book', async (req): Promise<SourceBook> => {
    const repo = records.get(req.params.id)
    const key = 'book:' + repo.sha
    const outline = await records.generate(repo.id, key + ':outline', () =>
      ground.ask(
        repo,
        'TASK=BOOK_OUTLINE\n为当前提交编写整本源码书的书名和篇、章、节目录。第一篇为工程与架构总览，后续为源码分析，有合适的综合任务时增设实战篇。标题不含编号。',
        outlineSchema,
        repo.name,
        writingSkills,
      ),
    )
    const chapters = outline.parts[0].chapters
    const sectionTitles = chapters.flatMap((c) => c.sections)
    const overview = await records.generate(repo.id, key + ':overview', async () => {
      const { sections } = await ground.ask(
        repo,
        'TASK=BOOK_OVERVIEW\n根据全书大纲，仅写第一篇总览。按第一篇各章各节的原顺序返回每节的完整 Markdown 正文，标题由界面呈现。以当前提交中的文件与实现核对工程位置、职责和关系。\n全书目录：' +
          JSON.stringify(outline),
        z.object({ sections: z.array(text).length(sectionTitles.length) }),
        repo.name,
        writingSkills,
      )
      let offset = 0
      return chapters.map((c) => {
        const prose = sections.slice(offset, offset + c.sections.length)
        offset += c.sections.length
        return prose
      })
    })
    return { sha: repo.sha, outline, overview }
  })
}
