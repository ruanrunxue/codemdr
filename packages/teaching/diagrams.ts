import { z } from 'zod'
import { Reference, referenceReader, type Grounding, type Ref } from './grounding.ts'
import type { Records } from '../learning-records/index.ts'
import type { Repository } from '../workspace/index.ts'

const Node = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  explanation: z.string(),
  ref: z.unknown().nullable(),
})
const Edge = z.object({
  from: z.string(),
  to: z.string(),
  label: z.string(),
  uncertain: z.boolean(),
  ref: Reference.nullable().optional(),
  evidence: z.string().optional(),
})
const Step = z.object({ node: z.string(), text: z.string() })
const Graph = z.object({
  nodes: z.array(Node).min(1).max(30),
  edges: z.array(Edge.extend({ ref: z.unknown().optional() })).max(80),
  steps: z.array(Step).optional(),
  selfCheck: z.object({ question: z.string(), answer: z.string() }),
})
export type Diagram = {
  nodes: { id: string; title: string; explanation: string; ref: Ref | null }[]
  edges: z.infer<typeof Edge>[]
  warnings: string[]
  directionCheckPending?: true
  steps: z.infer<typeof Step>[]
  selfCheck: { question: string; answer: string }
}
type DiagramEdge = Diagram['edges'][number]

function hasQuote(lines: string[] | null, evidence?: string) {
  return Boolean(evidence?.trim() && lines?.join('\n').includes(evidence.trim()))
}

// An explicit literal return terminates this path. Contradictory outcomes are
// detectable even if the model independently repeats the same wrong direction.
function literalReturn(line: string) {
  if (line.trim().includes('\n')) return undefined
  const match = /\breturn\s+(?:'([^'\\]*)'|"([^"\\]*)"|(true|false|null|-?\d+))\s*;?\s*}?\s*$/.exec(
    line,
  )
  if (!match) return undefined
  return match[3] ?? JSON.stringify(match[1] ?? match[2])
}

// Resolve a relation from the cited source without showing the proposed from/to pair.
async function checkDirections(
  ground: Grounding,
  repo: Repository,
  graph: Diagram,
  read: ReturnType<typeof referenceReader>,
) {
  const candidates = graph.edges.filter((edge) => !edge.uncertain)
  if (!candidates.length) return graph
  const nodes = []
  for (const { id, title, ref } of graph.nodes) {
    const code = ref ? (await read(ref, 6))?.join('\n').slice(0, 600) : undefined
    nodes.push({ id, title, ref, code })
  }
  const located = new Map(nodes.filter((n) => n.code?.trim()).map((n) => [n.id, n]))
  const schema = z.object({
    directions: z.array(
      z.object({
        index: z.number().int(),
        from: z.string(),
        to: z.string(),
      }),
    ),
  })
  const verifiedEdges = new Set<DiagramEdge>()
  for (let start = 0; start < candidates.length; start += 10) {
    const batch = candidates.slice(start, start + 10)
    const questions = []
    for (const [index, edge] of batch.entries()) {
      if (!edge.ref || !located.has(edge.from) || !located.has(edge.to)) continue
      const site = edge.ref
      const target = located.get(edge.to)!
      const outcome = literalReturn(edge.evidence ?? '')
      const targetOutcome = literalReturn(target.code ?? '')
      if (
        site.path === target.ref?.path &&
        outcome !== undefined &&
        targetOutcome !== undefined &&
        outcome !== targetOutcome
      )
        continue
      if (!hasQuote(await read(site), edge.evidence)) continue
      const context = await read({
        path: site.path,
        line: Math.max(1, site.line - 4),
        end: site.line,
      })
      questions.push({
        index,
        condition: edge.label,
        ref: site,
        context: context?.join('\n').slice(-1000),
        evidence: edge.evidence?.slice(0, 1200),
      })
    }
    if (!questions.length) continue
    const check = await ground
      .ask(
        repo,
        'TASK=VERIFY_DIRECTIONS\n独立对照当前提交，逐条根据条件、逐字引文、节点含义和源码位置推导起点和终点。分清条件成立、未成立，调用者、被调用者。需要上下文时用 read_source 读取引用前后的代码。仅返回证据足以确定的 index 和一对节点 ID；有歧义、依赖配置或条件相反时省略该项。\n' +
          JSON.stringify({ nodes, questions }),
        schema,
        repo.name,
      )
      .catch(() => null)
    if (!check) graph.directionCheckPending = true
    for (const { index } of questions) {
      const answers = check?.directions.filter((answer) => answer.index === index)
      const edge = batch[index]
      if (answers?.length === 1 && answers[0].from === edge.from && answers[0].to === edge.to)
        verifiedEdges.add(edge)
    }
  }
  for (const edge of candidates) {
    if (verifiedEdges.has(edge)) continue
    edge.uncertain = true
    graph.warnings.push(edge.label + ' 的方向待确认')
  }
  return graph
}

export async function diagram(
  ground: Grounding,
  repo: Repository,
  task: string,
  query: string,
): Promise<Diagram> {
  const read = referenceReader(repo)
  const raw = await ground.ask(
    repo,
    task +
      '\n每个节点 ref 是 {path,line,end}（找不到依据时为 null）。使用唯一 id。连线应描述调用、数据传递或条件；动态目标需注明不确定。每条确认的连线附 ref 和该范围内直接支撑连线方向的原文 evidence，分支应包含条件或目的语句。',
    Graph,
    query,
  )
  const warnings: string[] = [],
    nodes: Diagram['nodes'] = []
  for (const n of raw.nodes) {
    if (nodes.some((old) => old.id === n.id)) {
      warnings.push('重复节点 ' + n.title + ' 待确认')
      continue
    }
    const parsed = Reference.safeParse(n.ref)
    let ref = parsed.success && (await read(parsed.data, 1)) ? parsed.data : null
    if (!ref) {
      const fix = await ground
        .ask(
          repo,
          'TASK=FIX_REFERENCE\n核查此节点的位置，无法核实时返回 null。' + JSON.stringify(n),
          z.object({ ref: Reference.nullable() }),
          n.title,
        )
        .catch(() => null)
      if (fix?.ref && (await read(fix.ref, 1))) ref = fix.ref
    }
    if (!ref) warnings.push(n.title + ' 的源码位置待确认')
    nodes.push({ ...n, ref })
  }
  const ids = new Set(nodes.map((n) => n.id)),
    edges: Diagram['edges'] = []
  async function supported(edge: z.infer<typeof Edge>) {
    if (!ids.has(edge.from) || !ids.has(edge.to) || !edge.ref || !edge.evidence?.trim())
      return false
    return hasQuote(await read(edge.ref), edge.evidence)
  }
  for (const candidate of raw.edges) {
    const parsed = Reference.safeParse(candidate.ref)
    const edge = { ...candidate, ref: parsed.success ? parsed.data : null }
    if (await supported(edge)) {
      edges.push(edge)
      continue
    }
    const fixed = await ground
      .ask(
        repo,
        'TASK=FIX_EDGE\n核对条件和去向，仅修复这条连线，起终点必须来自 ' +
          JSON.stringify([...ids]) +
          '。给出 ref 和证实方向的逐字原文 evidence。原连线 ' +
          JSON.stringify(candidate),
        z.object({ edge: Edge.nullable() }),
        edge.label,
      )
      .catch(() => null)
    if (fixed?.edge && (await supported(fixed.edge))) {
      edges.push(fixed.edge)
      continue
    }
    warnings.push(edge.label + ' 的连线待确认')
    if (ids.has(edge.from) && ids.has(edge.to))
      edges.push({ ...edge, ref: null, evidence: undefined, uncertain: true })
  }
  const steps: z.infer<typeof Step>[] = []
  for (const step of raw.steps ?? []) {
    if (ids.has(step.node)) {
      steps.push(step)
      continue
    }
    const fixed = await ground
      .ask(
        repo,
        'TASK=FIX_STEP\n仅修复此讲解步骤，聚焦节点须来自 ' +
          JSON.stringify([...ids]) +
          '。原步骤 ' +
          JSON.stringify(step),
        z.object({ step: Step.nullable() }),
        step.text,
      )
      .catch(() => null)
    if (fixed?.step && ids.has(fixed.step.node)) steps.push(fixed.step)
    else warnings.push(step.text + ' 的聚焦节点待确认')
  }
  if (!steps.length) for (const node of nodes) steps.push({ node: node.id, text: node.explanation })
  return { nodes, edges, steps, warnings, selfCheck: raw.selfCheck }
}

export async function savedDiagram(
  records: Records,
  ground: Grounding,
  repo: Repository,
  key: string,
  create?: () => Promise<Diagram>,
) {
  const checkedKey = 'directions:v2:' + key
  const checked = records.read<Diagram | null>(repo.id, checkedKey, null)
  if (checked) return checked
  const draft = create
    ? await records.generate(repo.id, key, create)
    : records.read<Diagram | null>(repo.id, key, null)
  if (!draft) return null
  return records.generate(
    repo.id,
    checkedKey,
    async () => {
      const read = referenceReader(repo)
      for (const n of draft.nodes) {
        if (n.ref && !(await read(n.ref, 1))) {
          n.ref = null
          draft.warnings.push(n.title + ' 的源码位置待确认')
        }
      }
      for (const edge of draft.edges) {
        if (edge.ref && !(await read(edge.ref, 1))) {
          edge.ref = null
          edge.uncertain = true
          draft.warnings.push(edge.label + ' 的源码位置待确认')
        }
      }
      return checkDirections(ground, repo, draft, read)
    },
    (graph) => !graph.directionCheckPending,
  )
}
