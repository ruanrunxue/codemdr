import React, { Suspense, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Citation } from './Questions.tsx'
import { Canvas } from './DiagramView.tsx'
import { api } from './api.ts'
import type { Diagram } from '../packages/teaching/diagrams.ts'
import type { Location } from './Source.tsx'
export function Flow({
  id,
  topic,
  open,
  onFocus,
}: {
  onFocus: (node: string, step: number) => void
  id: string
  topic: string
  open: (l: Location) => void
}) {
  const [graph, setGraph] = useState<Diagram>(),
    [step, setStep] = useState(0),
    [focus, setFocus] = useState(''),
    [error, setError] = useState(''),
    [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    api<Diagram>('repos/' + id + '/lessons/' + topic + '/flow', {})
      .then((v) => {
        if (active) {
          setGraph(v)
          setFocus(v.steps[0]?.node ?? v.nodes[0].id)
          onFocus(v.steps[0]?.node ?? v.nodes[0].id, 0)
          setError('')
        }
      })
      .catch((e) => active && setError(String(e)))
    return () => {
      active = false
    }
  }, [id, topic, attempt])
  if (!graph)
    return (
      <p>
        {error || 'Pi 正在核对源码流程…'}{' '}
        {error && <Button onClick={() => setAttempt((v) => v + 1)}>重试流程图</Button>}
      </p>
    )
  const selected = graph.nodes.find((n) => n.id === focus)
  function choose(nodeId: string) {
    setFocus(nodeId)
    const ref = graph!.nodes.find((n) => n.id === nodeId)?.ref
    if (ref) open(ref)
    const i = graph!.steps.findIndex((s) => s.node === nodeId)
    if (i >= 0) setStep(i)
    onFocus(nodeId, i)
  }
  function move(next: number) {
    setStep(next)
    setFocus(graph!.steps[next].node)
    onFocus(graph!.steps[next].node, next)
  }
  return (
    <section className="my-5">
      <h3>源码流程图</h3>
      <Suspense fallback={<p>正在打开画布…</p>}>
        <Canvas
          url={'/api/repos/' + id + '/diagrams/' + topic}
          graph={graph}
          focus={focus}
          choose={choose}
        />
      </Suspense>
      <div className="my-2 flex flex-wrap gap-2">
        {graph.nodes.map((n) => (
          <Button
            key={n.id}
            size="sm"
            variant={n.id === focus ? 'secondary' : 'ghost'}
            onClick={() => choose(n.id)}
          >
            {n.title}
          </Button>
        ))}
      </div>
      <ul className="list-inside list-disc text-sm text-muted-foreground">
        {graph.edges.map((e, i) => (
          <li key={i}>
            {graph.nodes.find((n) => n.id === e.from)?.title} → {e.label} →{' '}
            {graph.nodes.find((n) => n.id === e.to)?.title}
            {e.uncertain ? '（待确认）' : ''}
            {e.ref && <Citation refValue={e.ref} open={open} />}
          </li>
        ))}
      </ul>
      <p aria-label="当前步骤" className="my-3">
        {graph.steps[step]?.node === focus ? graph.steps[step].text : selected?.explanation}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={step === 0} onClick={() => move(step - 1)}>
          上一步
        </Button>
        <Button
          variant="outline"
          disabled={step >= graph.steps.length - 1}
          onClick={() => move(step + 1)}
        >
          下一步
        </Button>
        <Button
          variant="link"
          disabled={!selected?.ref}
          onClick={() => selected?.ref && open(selected.ref)}
        >
          打开当前步骤源码
        </Button>
      </div>
      {graph.warnings.map((w, i) => (
        <p key={i}>{w}</p>
      ))}
    </section>
  )
}
