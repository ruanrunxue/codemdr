import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Check, CornerDownLeft, ListOrdered, BookOpen } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { api } from './api.ts'
import type { Topic, Route, Progress, Lesson } from '../server/courses.ts'
import { Citation } from './Citation.tsx'
import type { Location } from './Source.tsx'

export function useCourse(
  id: string | undefined,
  ready: boolean,
  modelVersion: number,
  initialTopic?: string,
) {
  const [route, setRoute] = useState<Route>()
  const [visited, setVisited] = useState<string[]>([])
  const [current, setCurrent] = useState(initialTopic ?? 'overview')
  const [lesson, setLesson] = useState<Lesson>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const requested = useRef(initialTopic)
  const seq = useRef(0)
  const base = 'repos/' + id
  const visit = useCallback(
    async (topic: string) => {
      const token = ++seq.current
      setCurrent(topic)
      setLesson(undefined)
      setError('')
      try {
        const result = await api<Lesson>(base + '/lessons/' + topic, {})
        if (token === seq.current) {
          setLesson(result)
          setVisited((old) => (old.includes(topic) ? old : [...old, topic]))
        }
      } catch (e) {
        if (token === seq.current) setError(String(e))
      }
    },
    [base],
  )
  useEffect(() => {
    if (!id || !ready) return
    let active = true
    const token = seq.current
    api<{ route: Route; progress: Progress }>(base + '/route', {})
      .then((v) => {
        if (!active) return
        setRoute(v.route)
        setVisited(v.progress.visited)
        setError('')
        if (token !== seq.current) return
        const topic = requested.current ?? v.progress.current
        if (requested.current || topic !== 'overview') void visit(topic)
        requested.current = undefined
      })
      .catch((e) => {
        if (active) setError(String(e))
      })
    return () => {
      active = false
    }
  }, [id, ready, base, modelVersion, attempt, visit])
  return {
    route,
    setRoute,
    current,
    topic: route?.topics.find((t) => t.id === current),
    lesson,
    error,
    visited,
    visit,
    retry: () => (current === 'overview' ? setAttempt((n) => n + 1) : void visit(current)),
  }
}

export function CourseNav({
  id,
  course,
  choose,
  open,
  readingBook,
  setReadingBook,
}: {
  id: string
  course: ReturnType<typeof useCourse>
  readingBook: boolean
  setReadingBook: (value: boolean) => void
  choose: (id: string) => void
  open: (l: Location) => void
}) {
  const { route } = course
  const [goal, setGoal] = useState('')
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  function station(t: Topic, index?: number) {
    return (
      <div className="station" data-active={t.id === course.current} key={t.id}>
        <Button variant="ghost" aria-label={t.title} title={t.reason} onClick={() => choose(t.id)}>
          {typeof index === 'number' && (
            <span className="station-number">{String(index + 1).padStart(2, '0')}</span>
          )}
          <span>{t.title}</span>
          {course.visited.includes(t.id) && <Check aria-label="已读" />}
        </Button>
        {(course.route?.goal || (t.id === course.current && t.ref)) && (
          <div className="station-reason">
            {t.reason} {t.ref && <Citation refValue={t.ref} open={open} />}
          </div>
        )}
      </div>
    )
  }
  return (
    <Tabs
      value={readingBook ? 'book' : 'route'}
      onValueChange={(tab) => setReadingBook(tab === 'book')}
      className="course-nav"
    >
      <TabsList>
        <TabsTrigger value="route">
          <ListOrdered />
          学习路线
        </TabsTrigger>
        <TabsTrigger value="book">
          <BookOpen />
          源码书
        </TabsTrigger>
      </TabsList>
      {route && (
        <TabsContent value="route">
          <ol>
            {route.order.map((id, i) => (
              <li key={id}>{station(route.topics.find((t) => t.id === id)!, i)}</li>
            ))}
          </ol>
          <Button
            size="sm"
            variant="ghost"
            className="goal-button"
            onClick={() => setEditing(!editing)}
          >
            {route.goal || '调整学习目标'}
          </Button>
          {editing && (
            <form
              className="goal-form"
              onSubmit={async (e) => {
                e.preventDefault()
                setSaving(true)
                setError('')
                try {
                  course.setRoute(await api<Route>('repos/' + id + '/route/goal', { goal }))
                  setGoal('')
                  setEditing(false)
                } catch (e) {
                  setError(String(e))
                } finally {
                  setSaving(false)
                }
              }}
            >
              <Input
                aria-label="新的学习目标"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="新的学习目标"
                required
              />
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="调整后续路线"
                disabled={saving || !goal.trim()}
              >
                <CornerDownLeft />
              </Button>
            </form>
          )}
          {error && <p role="alert">{error}</p>}
        </TabsContent>
      )}
      <TabsContent value="book">
        <a className="text-sm underline" href="#source-book">
          阅读源码书
        </a>
      </TabsContent>
    </Tabs>
  )
}
