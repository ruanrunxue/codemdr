import React, { useEffect, useRef, useState } from 'react'
import {
  Tldraw,
  DEFAULT_THEME,
  createShapeId,
  toRichText,
  type Editor,
  type TLEventInfo,
} from 'tldraw'
import dagre from '@dagrejs/dagre'
import { getAssetUrls } from '@tldraw/assets/selfHosted.js'
import 'tldraw/tldraw.css'
import type { Diagram } from '../packages/teaching/diagrams.ts'
const assets = getAssetUrls({ baseUrl: '/drawing-assets/' })
// Canvas overlays paint pixels directly and cannot resolve CSS variables on their own.
function shadcnCanvasThemes() {
  const styles = getComputedStyle(document.documentElement)
  const token = (name: string) => styles.getPropertyValue('--' + name).trim()
  const palette = {
    ...DEFAULT_THEME.colors.light,
    text: token('foreground'),
    background: token('background'),
    solid: token('card'),
    selectionStroke: token('primary'),
    selectionFill: token('background'),
    selectedContrast: token('primary-foreground'),
    brushStroke: token('ring'),
    brushFill: token('muted'),
    black: {
      ...DEFAULT_THEME.colors.light.black,
      solid: token('foreground'),
      semi: token('muted'),
      fill: token('muted'),
    },
  }
  return { default: { ...DEFAULT_THEME, colors: { light: palette, dark: palette } } }
}
export default function Canvas({
  graph,
  focus,
  choose,
}: {
  graph: Diagram
  focus?: string
  choose: (id: string) => void
}) {
  const [themes] = useState(shadcnCanvasThemes)
  const [editor, setEditor] = useState<Editor>()
  const action = useRef(choose)
  action.current = choose
  useEffect(() => {
    if (!editor || !focus) return
    const index = graph.nodes.findIndex((n) => n.id === focus)
    const bounds = editor.getShapePageBounds(createShapeId('node-' + index))
    if (bounds) {
      editor.select(createShapeId('node-' + index))
      editor.zoomToBounds(bounds, { targetZoom: 1, animation: { duration: 180 } })
    }
  }, [editor, focus, graph])
  return (
    <div
      className="diagram relative h-80 overflow-hidden rounded-md border"
      aria-label="源码关系画布"
    >
      <Tldraw
        themes={themes}
        hideUi
        assetUrls={assets}
        licenseKey={import.meta.env.VITE_TLDRAW_LICENSE_KEY}
        onMount={(ed) => {
          const g = new dagre.graphlib.Graph({ multigraph: true })
            .setGraph({ rankdir: 'LR', nodesep: 60, ranksep: 130 })
            .setDefaultEdgeLabel(() => ({}))
          for (const n of graph.nodes) g.setNode(n.id, { width: 190, height: 86 })
          graph.edges.forEach((edge, i) => g.setEdge(edge.from, edge.to, {}, String(i)))
          dagre.layout(g)
          graph.edges.forEach((edge, i) => {
            const pts = g.edge({ v: edge.from, w: edge.to, name: String(i) }).points,
              first = pts[0],
              last = pts.at(-1)!
            ed.createShape({
              id: createShapeId('edge-' + i),
              type: 'arrow',
              x: first.x,
              y: first.y,
              props: {
                start: { x: 0, y: 0 },
                end: { x: last.x - first.x, y: last.y - first.y },
                arrowheadEnd: 'arrow',
                richText: toRichText(edge.label + (edge.uncertain ? '（待确认）' : '')),
                size: 's',
                dash: edge.uncertain ? 'dashed' : 'solid',
              },
            })
          })
          graph.nodes.forEach((n, i) => {
            const pos = g.node(n.id)
            ed.createShape({
              id: createShapeId('node-' + i),
              type: 'geo',
              x: pos.x - 95,
              y: pos.y - 43,
              props: {
                geo: 'rectangle',
                w: 190,
                h: 86,
                richText: toRichText(n.title),
                size: 's',
                font: 'sans',
                color: 'black',
                fill: 'semi',
                dash: 'solid',
              },
            })
          })
          ed.zoomToFit({ animation: { duration: 0 } })
          ed.updateInstanceState({ isReadonly: true })
          setEditor(ed)
          function pointer(event: TLEventInfo) {
            if (event.type === 'pointer' && event.name === 'pointer_up') {
              const shape = ed.getShapeAtPoint(ed.inputs.getCurrentPagePoint(), { hitInside: true })
              const node = graph.nodes.find((_, i) => shape?.id === createShapeId('node-' + i))
              if (node) action.current(node.id)
            }
          }
          ed.on('event', pointer)
          return () => {
            ed.off('event', pointer)
          }
        }}
      />
    </div>
  )
}
