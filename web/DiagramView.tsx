import React, { lazy, Suspense, useEffect, useState } from 'react'
import { ArrowUpRight, Workflow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api } from './api.ts'
import { Citation } from './Citation.tsx'
import type { Diagram } from '../packages/teaching/diagrams.ts'
import type { Location } from './Source.tsx'
const Canvas = lazy(() => import('./Canvas.tsx'))

export type Focus = { node: string; title: string; step: number }
export function useDiagram(id: string, topic: string, enabled: boolean, modelVersion: number) {
  const [graph, setGraph] = useState<Diagram>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let active = true
    setError('')
    const path = topic === 'overview' ? 'architecture' : 'lessons/' + topic + '/flow'
    api<Diagram>('repos/' + id + '/' + path, {})
      .then((g) => {
        if (active) setGraph(g)
      })
      .catch((e) => {
        if (active) setError(String(e))
      })
    return () => {
      active = false
    }
  }, [id, topic, enabled, attempt, modelVersion])
  return {
    graph,
    error,
    retry: () => setAttempt((n) => n + 1),
    url: '/api/repos/' + id + '/diagrams/' + topic,
  }
}

export function DiagramCard({
  title,
  expand,
  preview,
}: {
  title: string
  expand: () => void
  preview?: React.ReactNode
}) {
  return (
    <section className="diagram-card">
      <Button variant="ghost" className="diagram-launch" onClick={expand}>
        <span className="attachment-icon">
          <Workflow />
        </span>
        <span>{title}</span>
        <ArrowUpRight className="ml-auto" />
      </Button>
      {preview}
    </section>
  )
}

export function GraphCanvas({
  data,
  focus,
  choose,
  preview = false,
}: {
  data: ReturnType<typeof useDiagram>
  focus?: Focus
  choose: (id: string) => void
  preview?: boolean
}) {
  if (!data.graph) return null
  return (
    <Suspense fallback={<p role="status">正在打开画布…</p>}>
      <Canvas
        url={data.url}
        graph={data.graph}
        focus={focus?.node}
        choose={choose}
        preview={preview}
      />
    </Suspense>
  )
}
export function DiagramDetails({
  data,
  focus,
  choose,
  open,
  overview,
}: {
  data: ReturnType<typeof useDiagram>
  focus?: Focus
  choose: (id: string, showSource?: boolean, step?: number) => void
  open: (l: Location) => void
  overview: boolean
}) {
  const [quiz, setQuiz] = useState(false),
    [answer, setAnswer] = useState(false)
  const { graph } = data
  if (data.error)
    return (
      <p role="alert">
        {data.error}{' '}
        <Button variant="link" onClick={data.retry}>
          重试绘图
        </Button>
      </p>
    )
  if (!graph) return <p role="status">Pi 正在核对源码并绘图…</p>
  const step = focus?.step ?? 0,
    node = graph.nodes.find((n) => n.id === (focus?.node ?? graph.steps[0]?.node)) ?? graph.nodes[0]
  function move(i: number) {
    const s = graph!.steps[i]
    if (s) choose(s.node, false, i)
  }
  return (
    <div className="diagram-details">
      <GraphCanvas
        data={data}
        focus={focus ?? { node: node.id, step, title: node.title }}
        choose={(id) => choose(id, true)}
      />
      <div className="node-list">
        {graph.nodes.map((n) => (
          <Button
            key={n.id}
            size="sm"
            variant={node.id === n.id ? 'secondary' : 'ghost'}
            onClick={() => choose(n.id, true)}
          >
            {n.title}
          </Button>
        ))}
      </div>
      <p aria-label="当前步骤">
        {graph.steps[step]?.node === node.id ? graph.steps[step].text : node.explanation}
      </p>
      <div className="node-list">
        <Button size="sm" variant="outline" disabled={step <= 0} onClick={() => move(step - 1)}>
          上一步
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={step >= graph.steps.length - 1}
          onClick={() => move(step + 1)}
        >
          下一步
        </Button>
        <Button
          size="sm"
          variant="link"
          disabled={!node.ref}
          onClick={() => node.ref && open(node.ref)}
        >
          打开当前步骤源码
        </Button>
      </div>
      <ul className="relations">
        {graph.edges.map((e, i) => (
          <li key={i}>
            {graph.nodes.find((n) => n.id === e.from)?.title} → {e.label} →{' '}
            {graph.nodes.find((n) => n.id === e.to)?.title}
            {e.uncertain ? '（待确认）' : ''}
            {e.ref && <Citation refValue={e.ref} open={open} />}
          </li>
        ))}
      </ul>
      {graph.warnings.map((w, i) => (
        <p key={i} className="text-sm text-muted-foreground">
          {w}
        </p>
      ))}
      <Button variant="secondary" size="sm" onClick={() => setQuiz(!quiz)}>
        {overview ? '概览自测' : '课程自测'}
      </Button>
      {quiz && (
        <div>
          <p>{graph.selfCheck.question}</p>
          <Button variant="link" onClick={() => setAnswer(!answer)}>
            查看参考答案
          </Button>
          {answer && <p>{graph.selfCheck.answer}</p>}
        </div>
      )}
    </div>
  )
}
