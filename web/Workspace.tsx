import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronRight, FolderCode } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Prose } from './Prose.tsx'
import type { Destination } from './Library.tsx'
import { Overview } from './Overview.tsx'
import { Citation } from './Citation.tsx'
import { Conversation, type Scope } from './Questions.tsx'
import { DiagramCard, DiagramDetails, GraphCanvas, useDiagram, type Focus } from './DiagramView.tsx'
import { ReadingPanel, type Panel } from './ReadingPanel.tsx'
import { Source, type Location } from './Source.tsx'
import type { Repository } from '../packages/workspace/index.ts'
import type { useCourse } from './Course.tsx'

export default function Workspace({
  repo,
  course,
  modelVersion,
  status,
  sourceRequest,
  configure,
  initialPanel,
  initialTurn,
}: {
  initialTurn?: Destination['turn']
  initialPanel?: Panel
  configure: () => void
  sourceRequest?: Location
  repo: Repository
  course: ReturnType<typeof useCourse>
  modelVersion: number
  status: React.ReactNode
}) {
  const overview = course.current === 'overview'
  const [panel, setPanel] = useState<Panel | null>(initialPanel ?? null)
  const [location, setLocation] = useState<Location | null>(null)
  const [requested, setRequested] = useState(initialPanel === 'diagram')
  const [focus, setFocus] = useState<Focus>()
  const [scope, setScope] = useState<Scope>(initialTurn?.scope ?? (overview ? 'repo' : 'course'))
  const graph = useDiagram(
    repo.id,
    course.current,
    requested || Boolean(course.lesson && !overview),
    modelVersion,
  )
  const host = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const anchor = useRef<{ el: Element; top: number } | null>(null)
  function changePanel(next: Panel | null) {
    if (panel !== next) {
      const scroll = host.current?.querySelector('.transcript')
      const top = scroll?.getBoundingClientRect().top
      const el =
        top !== undefined &&
        Array.from(
          scroll!.querySelectorAll(
            '.repo-line,.lesson-block h2,.prose p,.snippet,.diagram-launch,.user-message',
          ),
        ).find((e) => e.getBoundingClientRect().bottom > top)
      if (el) anchor.current = { el, top: el.getBoundingClientRect().top }
      if (!panel)
        opener.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null
    }
    if (next === 'diagram') setRequested(true)
    setPanel(next)
  }
  useLayoutEffect(() => {
    const scroll = host.current?.querySelector('.transcript')
    if (anchor.current?.el.isConnected && scroll) {
      scroll.scrollTop += anchor.current.el.getBoundingClientRect().top - anchor.current.top
      anchor.current = null
    }
    if (!panel && opener.current) {
      const target = opener.current.isConnected
        ? opener.current
        : host.current?.querySelector<HTMLElement>('.diagram-launch')
      target?.focus({ preventScroll: true })
      opener.current = null
    }
  }, [panel])
  function open(ref: Location) {
    setLocation(ref)
    changePanel('source')
  }
  useEffect(() => {
    if (sourceRequest) {
      setLocation(sourceRequest)
      setPanel('source')
    }
  }, [sourceRequest])
  function choose(id: string, showSource = false, step?: number) {
    const node = graph.graph?.nodes.find((n) => n.id === id)
    if (!node) return
    setFocus({
      node: id,
      title: node.title,
      step: step ?? graph.graph!.steps.findIndex((s) => s.node === id),
    })
    setScope('node')
    if (showSource && node.ref) open(node.ref)
  }
  const title = overview ? '查看模块图' : '展开流程图'
  return (
    <div className="workspace" ref={host}>
      <Conversation
        id={repo.id}
        topic={course.current}
        scope={scope}
        focus={focus}
        setScope={setScope}
        showPanel={changePanel}
        initialTurn={initialTurn?.index}
        open={open}
      >
        <section className="lesson-block">
          <div className="repo-line">
            <FolderCode />
            <h1>{repo.name}</h1>
            <ChevronRight />
            <Button variant="ghost" size="sm" onClick={() => changePanel('source')}>
              浏览源码
            </Button>
          </div>
          {status}
          {overview ? (
            <Overview configure={configure} id={repo.id} modelVersion={modelVersion} />
          ) : (
            <div className="lesson-prose">
              <h2>{course.topic?.title}</h2>
              {course.lesson ? (
                <Prose text={course.lesson.text} />
              ) : (
                <p role="status">Pi 正在准备这节课…</p>
              )}
              {course.lesson?.excerpts.map((x, i) => (
                <div className="snippet" key={i}>
                  <Citation refValue={x.ref} open={open} />
                  <pre>{x.code}</pre>
                </div>
              ))}
            </div>
          )}
          {(overview || course.lesson) && (
            <DiagramCard
              title={title}
              expand={() => changePanel('diagram')}
              preview={
                graph.graph && panel !== 'diagram' ? (
                  <GraphCanvas
                    data={graph}
                    focus={focus}
                    preview
                    choose={(id) => choose(id, true)}
                  />
                ) : undefined
              }
            />
          )}
          {course.error && !(overview && course.error.includes('教学模型')) && (
            <p role="alert">
              {course.error}{' '}
              <Button variant="link" onClick={course.retry}>
                重试
              </Button>
            </p>
          )}
        </section>
      </Conversation>
      {panel && (
        <ReadingPanel panel={panel} switchTo={changePanel} close={() => changePanel(null)}>
          {panel === 'source' ? (
            <Source repo={repo} location={location} open={open} />
          ) : (
            <DiagramDetails
              data={graph}
              focus={focus}
              choose={choose}
              open={open}
              overview={overview}
            />
          )}
        </ReadingPanel>
      )}
    </div>
  )
}
