import React, { lazy, Suspense, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Citation } from './Questions.tsx'
import { api } from './api.ts'
import type { Diagram } from '../packages/teaching/diagrams.ts'
import type { Location } from './Source.tsx'
export const Canvas = lazy(() => import('./Canvas.tsx'))
export function DiagramView({
  id,
  open,
  onFocus,
}: {
  id: string
  onFocus: (node: string, step: number) => void
  open: (l: Location) => void
}) {
  const [graph, setGraph] = useState<Diagram>(),
    [focus, setFocus] = useState(''),
    [busy, setBusy] = useState(false),
    [quiz, setQuiz] = useState(false),
    [answer, setAnswer] = useState(false),
    [error, setError] = useState('')
  const selected = graph?.nodes.find((n) => n.id === focus)
  function choose(nodeId: string) {
    setFocus(nodeId)
    onFocus(nodeId, graph?.steps?.findIndex((s) => s.node === nodeId) ?? 0)
    const n = graph?.nodes.find((n) => n.id === nodeId)
    if (n?.ref) open(n.ref)
  }
  return (
    <section className="my-4">
      {!graph ? (
        <Button
          variant="outline"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              setGraph(await api('repos/' + id + '/architecture', {}))
              setError('')
            } catch (e) {
              setError(String(e))
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? '正在绘图…' : '查看模块图'}
        </Button>
      ) : (
        <>
          <Suspense fallback={<p>正在打开画布…</p>}>
            <Canvas
              url={'/api/repos/' + id + '/diagrams/overview'}
              graph={graph}
              focus={focus}
              choose={choose}
            />
          </Suspense>
          <div className="my-2 flex flex-wrap gap-2">
            {graph.nodes.map((n) => (
              <Button variant="outline" size="sm" key={n.id} onClick={() => choose(n.id)}>
                {n.title}
              </Button>
            ))}
          </div>
          {selected && (
            <p>
              {selected.explanation}{' '}
              {selected.ref && <Citation refValue={selected.ref} open={open} />}
            </p>
          )}
          {graph.warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
          <Button variant="ghost" onClick={() => setQuiz(!quiz)}>
            概览自测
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
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
