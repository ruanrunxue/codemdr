import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Records } from '../packages/learning-records/index.ts'
import { files, type Repository } from '../packages/workspace/index.ts'
import { bookWriting } from '../packages/teaching/model.ts'
import type { Grounding } from '../packages/teaching/grounding.ts'

const text = z.string().trim().min(1)
const list = z.array(text).min(1)
const chineseProse = text.refine(
  (s) => /[\u3400-\u9fff]/u.test(s),
  '用中文写作，保留实际代码标识符',
)
const designItems = z
  .array(chineseProse)
  .min(1)
  .refine(
    (items) => new Set(items).size === items.length,
    '为本书写出不同的教学目标，勿重复摘录源码或工具说明',
  )
const chapter = z.object({ title: text, goal: text, sections: list })
const outlineSchema = z.object({
  title: text,
  parts: z.array(z.object({ title: text, chapters: z.array(chapter).min(1) })).min(2),
})
type Outline = z.infer<typeof outlineSchema>
const ids = z.array(z.int().positive()).min(1).describe('对应全书设计条目的编号，从 1 起')
function sourcePaths(tracked: Set<string>) {
  // Small snapshots fit in the schema; large repositories remain searchable with the source tools.
  const path = tracked.size && tracked.size <= 50 ? z.enum([...tracked]) : text
  return z
    .array(path)
    .min(1)
    .describe('当前提交的文件路径，不含行号或片段标记')
    .refine(
      (paths) => paths.every((p) => tracked.has(p)),
      '必须使用 Git 中的相对路径，如 reader.ts；不要附 :1-4 或 #L1 行号',
    )
}
function planSchema(tracked: Set<string>) {
  const plannedChapter = chapter.extend({
    goal: chineseProse,
    understandings: ids,
    objectives: ids,
    sources: sourcePaths(tracked),
  })
  return outlineSchema.extend({
    parts: z.array(z.object({ title: text, chapters: z.array(plannedChapter).min(1) })).min(2),
    design: z.object({
      bigIdeas: designItems,
      understandings: designItems,
      questions: designItems,
      transfer: designItems,
      objectives: designItems,
    }),
  })
}
type Plan = z.infer<ReturnType<typeof planSchema>>
const term = z.object({ name: text, definition: text })
// Earlier drafts have section text but no author-facing handoff.
type Draft = { sections: string[]; summary?: string; terms?: z.infer<typeof term>[] }
function hasSectionProse(paragraphs: string[], headings: string[]) {
  return (
    paragraphs.length === headings.length &&
    paragraphs.every((body) => body.trim() && !headings.includes(body.trim().replace(/^#+\s*/, '')))
  )
}

export type SourceBook = {
  sha: string
  outline: Outline
  overview: { title: string; sections: { title: string; body: string }[] }[]
  complete: boolean
}

const goalKinds = ['understandings', 'objectives'] as const

async function assignMissingGoals(plan: Plan, repo: Repository, ground: Grounding) {
  const chapters = plan.parts.flatMap((p) => p.chapters)
  const missing = goalKinds.flatMap((kind) => {
    const assigned = new Set(chapters.flatMap((c) => c[kind]))
    return plan.design[kind].flatMap((goal, i) =>
      assigned.has(i + 1) ? [] : [{ kind, id: i + 1, goal }],
    )
  })
  if (!missing.length) return plan

  const choices = chapters.map((c, i) => i + 1 + '. ' + c.title)
  const { destinations } = await ground.ask(
    repo,
    'TASK=BOOK_ALIGN\n下列全书目标尚无负责章节。按目标顺序为每项选一个最合适的已有章节，返回对应选项原文；保留已定目录。\n待分配目标：' +
      JSON.stringify(missing) +
      '\n章节与职责：' +
      JSON.stringify(
        chapters.map((c, i) => ({ choice: choices[i], goal: c.goal, sources: c.sources })),
      ),
    z.object({ destinations: z.array(z.enum(choices)).length(missing.length) }),
    repo.name,
    { ...bookWriting('outline'), sourceFiles: chapters[0].sources },
  )
  for (const [i, { kind, id }] of missing.entries()) {
    chapters[choices.indexOf(destinations[i])][kind].push(id)
  }
  return plan
}

export function bookRoutes(app: FastifyInstance, ground: Grounding, records: Records) {
  function savedBook(repo: Repository): SourceBook | null {
    const key = 'book:v1:' + repo.sha
    const stored =
      records.read<Outline | null>(repo.id, key + ':plan', null) ??
      records.read<Outline | null>(repo.id, key + ':outline', null)
    if (!stored) return null
    const outline = outlineSchema.parse(stored)
    const chapters = outline.parts[0].chapters
    const overview: SourceBook['overview'] = []
    for (const [i, c] of chapters.entries()) {
      const draft = records.read<Draft | null>(repo.id, key + ':overview:' + i, null)
      if (!draft || !hasSectionProse(draft.sections, c.sections)) break
      overview.push({
        title: c.title,
        sections: c.sections.map((title, j) => ({ title, body: draft.sections[j] })),
      })
    }
    return { sha: repo.sha, outline, overview, complete: overview.length === chapters.length }
  }

  const path = '/api/repos/:id/book'
  app.get<{ Params: { id: string } }>(path, async (req) => ({
    book: savedBook(records.get(req.params.id)),
  }))
  app.post<{ Params: { id: string } }>(path, async (req): Promise<SourceBook> => {
    const repo = records.get(req.params.id)
    const saved = savedBook(repo)
    if (saved?.complete) return saved
    const key = 'book:v1:' + repo.sha
    const plan = await records.generate(repo.id, key + ':plan', async () => {
      const tracked = new Set(await files(repo))
      const project = await records.generate(repo.id, key + ':init', () =>
        ground.ask(
          repo,
          'TASK=BOOK_INIT\n为这个提交初始化一本中文源码书。返回具体技术主题 subject、读者起点 audience 与代表性源码路径 sources。路径必须逐字出现在当前提交中。',
          z.object({
            subject: text,
            audience: text,
            sources: sourcePaths(tracked),
          }),
          repo.name,
          bookWriting('init'),
        ),
      )
      const existing = saved?.outline
      const resume = existing
        ? '\n沿用以下目录的书名、篇章标题、目标、节名与顺序，仅补充设计与章映射：' +
          JSON.stringify(existing)
        : ''
      const draft = await records.generate(repo.id, key + ':outline-draft', () =>
        ground.ask(
          repo,
          'TASK=BOOK_OUTLINE\n用中文设计全书预期结果并编排篇、章、节。只讨论仓库中的技术事实，工具说明不得作为教学目标。第一篇写工程与架构总览，后续分析典型流程，实战按需设置。小型单文件工程的总览只需一章。章和节用简短技术名称。每章列出实际源码路径 sources，并用从 1 起的编号关联 design 中的 understandings 和 objectives，每项目标至少有一章承载。\n项目登记：' +
            JSON.stringify(project) +
            resume,
          planSchema(tracked).refine(
            (p) =>
              p.parts.every((part) =>
                part.chapters.every((c) =>
                  goalKinds.every((kind) => c[kind].every((id) => id <= p.design[kind].length)),
                ),
              ) &&
              (!existing || JSON.stringify(outlineSchema.parse(p)) === JSON.stringify(existing)),
          ),
          repo.name,
          { ...bookWriting('outline'), sourceFiles: project.sources },
        ),
      )
      return assignMissingGoals(draft, repo, ground)
    })
    let previous = ''
    const glossary = new Map<string, string>()
    for (const [i, c] of plan.parts[0].chapters.entries()) {
      const chapterKey = key + ':overview:' + i
      const stored = records.read<Draft | null>(repo.id, chapterKey, null)
      if (stored && !hasSectionProse(stored.sections, c.sections))
        records.write(repo.id, chapterKey, null)
      const draft = await records.generate<Draft>(repo.id, chapterKey, async () => {
        const { paragraphs, summary, terms } = await ground.ask(
          repo,
          'TASK=BOOK_OVERVIEW\n' +
            `本章：第 1 篇第 ${i + 1} 章《${c.title}》。本章目标：${c.goal}。\n` +
            '按节序在 paragraphs 数组里写可直接阅读的中文正文。界面已显示节名，从解释技术事实的完整句子起笔。结合源码给出输入、条件与结果，并在正文中写出至少一条实际来源路径。summary 交接本章结论，terms 登记首次引入的术语。\n本章交接：' +
            JSON.stringify({
              sources: c.sources,
              understandings: c.understandings.map((id) => plan.design.understandings[id - 1]),
              objectives: c.objectives.map((id) => plan.design.objectives[id - 1]),
              previous,
              glossary: Object.fromEntries(glossary),
            }) +
            '\n全书目录与设计：' +
            JSON.stringify(plan),
          z.object({
            paragraphs: z
              .array(chineseProse.describe('该节的中文 Markdown 正文，可含源码摘录。'))
              .length(c.sections.length)
              .refine(
                (bodies) => hasSectionProse(bodies, c.sections),
                '每节须交付正文；复述目录标题不能作为讲解。',
              )
              .refine(
                (bodies) => c.sources.some((path) => bodies.some((body) => body.includes(path))),
                '正文须点明本章使用的实际源码路径。',
              ),
            summary: chineseProse,
            terms: z.array(term),
          }),
          c.sources[0],
          { ...bookWriting('chapter'), sourceFiles: c.sources },
        )
        return { sections: paragraphs, summary, terms }
      })
      previous = draft.summary ?? draft.sections.at(-1) ?? ''
      for (const t of draft.terms ?? [])
        if (!glossary.has(t.name)) glossary.set(t.name, t.definition)
    }
    return savedBook(repo)!
  })
}
