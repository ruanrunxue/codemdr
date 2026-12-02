import { Flow } from './Flow.tsx'
import { Input } from '@/components/ui/input'
import { Field, FieldLabel } from '@/components/ui/field'
import React, { useEffect, useRef, useState } from 'react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { api } from './api.ts'
import { Overview } from './Overview.tsx'
import { DiagramView } from './DiagramView.tsx'
import { Citation, Questions } from './Questions.tsx'
import type { Topic, Route, Progress, Lesson } from '../server/courses.ts'
import type { Location } from './Source.tsx'
export function Course({
  id,
  modelVersion,
  ready,
  open,
}: {
  id: string
  modelVersion: number
  ready: boolean
  open: (l: Location) => void
}) {
  const [route, setRoute] = useState<Route>(),
    [current, setCurrent] = useState('overview'),
    [lesson, setLesson] = useState<Lesson>(),
    [error, setError] = useState(''),
    [attempt, setAttempt] = useState(0)
  const [goal, setGoal] = useState(''),
    [adjusting, setAdjusting] = useState(false)
  const [context, setContext] = useState<{ node: string; step: number }>()
  const onFocus = (node: string, step: number) => setContext({ node, step })
  const seq = useRef(0),
    base = 'repos/' + id
  async function visit(topic: string) {
    const token = ++seq.current
    setCurrent(topic)
    setContext(undefined)
    setLesson(undefined)
    setError('')
    try {
      const v = await api<Lesson>(base + '/lessons/' + topic, {})
      if (seq.current === token) setLesson(v)
    } catch (e) {
      if (seq.current === token) setError(String(e))
    }
  }
  useEffect(() => {
    let active = true
    if (ready)
      api<{ route: Route; progress: Progress }>(base + '/route', {})
        .then((v) => {
          if (active) {
            setRoute(v.route)
            setError('')
            if (v.progress.current !== 'overview') void visit(v.progress.current)
          }
        })
        .catch((e) => active && setError(String(e)))
    return () => {
      active = false
      seq.current++
    }
  }, [base, ready, modelVersion, attempt])
  const topic = route?.topics.find((t) => t.id === current)
  function station(t: Topic) {
    return (
      <div key={t.id} className="border-l-2 pl-3">
        <Button variant={current === t.id ? 'secondary' : 'ghost'} onClick={() => void visit(t.id)}>
          {t.title}
        </Button>
        <p className="text-sm text-muted-foreground">
          {t.reason} {t.ref && <Citation refValue={t.ref} open={open} />}
        </p>
      </div>
    )
  }
  return (
    <section>
      {route && (
        <Tabs defaultValue="route" className="my-5">
          <TabsList>
            <TabsTrigger value="route">学习路线</TabsTrigger>
            <TabsTrigger value="directory">知识目录</TabsTrigger>
          </TabsList>
          <TabsContent value="route">
            <ol className="grid gap-2">
              {route.order.map((key) => {
                const t = route.topics.find((v) => v.id === key)!
                return <li key={key}>{station(t)}</li>
              })}
            </ol>
            {route.goal && <p>当前目标 · {route.goal}</p>}
            <form
              className="my-3 flex flex-wrap items-end gap-3"
              onSubmit={async (e) => {
                e.preventDefault()
                setAdjusting(true)
                setError('')
                try {
                  setRoute(await api<Route>(base + '/route/goal', { goal }))
                  setGoal('')
                } catch (e) {
                  setError(String(e))
                } finally {
                  setAdjusting(false)
                }
              }}
            >
              <Field className="max-w-sm">
                <FieldLabel htmlFor="new-goal">新的学习目标</FieldLabel>
                <Input
                  required
                  id="new-goal"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                />
              </Field>
              <Button variant="outline" disabled={adjusting}>
                调整后续路线
              </Button>
            </form>
          </TabsContent>
          <TabsContent value="directory">
            {[...new Set(route.topics.map((t) => t.theme))].map((theme) => (
              <section key={theme}>
                <h3>{theme}</h3>
                {route.topics.filter((t) => t.theme === theme).map(station)}
              </section>
            ))}
          </TabsContent>
        </Tabs>
      )}
      {current === 'overview' ? (
        <>
          <Overview id={id} modelVersion={modelVersion} />
          <DiagramView onFocus={onFocus} id={id} open={open} />
        </>
      ) : (
        <article className="my-5">
          <h2>{topic?.title}</h2>
          <p className="whitespace-pre-wrap">{lesson?.text ?? 'Pi 正在准备这节课…'}</p>
          {lesson?.excerpts.map((x, i) => (
            <div key={i}>
              <Citation refValue={x.ref} open={open} />
              <pre className="overflow-auto rounded-md bg-muted p-3">{x.code}</pre>
            </div>
          ))}
          {lesson && <Flow onFocus={onFocus} key={current} id={id} topic={current} open={open} />}
        </article>
      )}
      <Questions key={current} id={id} topic={current} open={open} {...context} />
      {error && (
        <div role="alert">
          {error}{' '}
          <Button
            variant="link"
            onClick={() =>
              current === 'overview' ? setAttempt((v) => v + 1) : void visit(current)
            }
          >
            重试
          </Button>
        </div>
      )}
    </section>
  )
}
