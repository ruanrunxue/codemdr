import React, { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Diagram } from '../packages/teaching/diagrams.ts'
import { drawioCellId } from '../packages/teaching/drawio-id.ts'

type ViewerWindow = Window & {
  openLessonDiagram: (
    xml: string,
    onSelect: (id: string) => void,
    color: string,
  ) => (id: string) => void
}

export default function Canvas({
  url,
  graph,
  focus,
  choose,
  preview = false,
}: {
  url: string
  preview?: boolean
  graph: Diagram
  focus?: string
  choose: (id: string) => void
}) {
  const [xml, setXml] = useState('')
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const focusCell = useRef<((id: string) => void) | undefined>(undefined)
  const latest = useRef({ choose, focus })
  latest.current = { choose, focus }

  useEffect(() => {
    const controller = new AbortController()
    setXml('')
    setError('')
    focusCell.current = undefined
    async function load() {
      const response = await fetch(url, { signal: controller.signal })
      if (!response.ok) throw Error((await response.json()).message || '图形生成失败')
      const text = await response.text()
      if (!controller.signal.aborted) setXml(text)
    }
    load().catch((e) => {
      if (!controller.signal.aborted) setError(String(e))
    })
    return () => controller.abort()
  }, [url, attempt])
  useEffect(() => {
    if (focus) focusCell.current?.(drawioCellId(focus))
  }, [focus])
  if (error)
    return (
      <div role="alert">
        {error}{' '}
        <Button variant="outline" onClick={() => setAttempt(attempt + 1)}>
          重试绘图
        </Button>
      </div>
    )
  if (!xml) return <p role="status">正在用 draw.io 绘图…</p>
  return (
    <div className="flex flex-col items-start gap-1">
      <iframe
        title={preview ? '课程图预览' : '源码关系画布'}
        className={preview ? 'graph-preview' : 'graph-canvas'}
        src="/drawio/viewer.html"
        onLoad={(event) => {
          try {
            const viewer = event.currentTarget.contentWindow as ViewerWindow
            focusCell.current = viewer.openLessonDiagram(
              xml,
              (id) => {
                const node = graph.nodes.find((n) => drawioCellId(n.id) === id)
                if (node) latest.current.choose(node.id)
              },
              document.documentElement.classList.contains('dark')
                ? getComputedStyle(document.body).backgroundColor
                : getComputedStyle(document.body).color,
            )
            if (latest.current.focus) focusCell.current(drawioCellId(latest.current.focus))
          } catch (e) {
            setError('draw.io 画布加载失败。' + String(e))
          }
        }}
      />
      {!preview && (
        <Button asChild variant="link" size="sm">
          <a href={url} download="课程图.drawio">
            下载 draw.io 图
          </a>
        </Button>
      )}
    </div>
  )
}
