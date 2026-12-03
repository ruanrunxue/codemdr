import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, Check, Copy, FileCode2, Plus, Workflow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import { Prose } from './Prose.tsx'
import { Composer } from './Composer.tsx'
import { api } from './api.ts'
import type { Turn } from '../server/questions.ts'
import type { Location } from './Source.tsx'
import { Citation } from './Citation.tsx'
import type { Panel } from './ReadingPanel.tsx'
import type { Focus } from './DiagramView.tsx'
export type Scope = 'repo' | 'course' | 'node'

const pending = new Map<string, { question: string; draftKey: string; result: Promise<Turn[]> }>()
function CopyAnswer({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'error'>('idle')
  useEffect(() => {
    if (state === 'idle') return
    const timer = setTimeout(() => setState('idle'), 2000)
    return () => clearTimeout(timer)
  }, [state])
  return (
    <div className="reply-actions">
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label="复制回答"
        title="复制回答"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            setState('done')
          } catch {
            setState('error')
          }
        }}
      >
        {state === 'done' ? <Check /> : <Copy />}
      </Button>
      <small role="status">
        {state === 'done' ? '已复制' : state === 'error' ? '浏览器未允许复制' : ''}
      </small>
    </div>
  )
}
export function Conversation({
  id,
  topic,
  scope,
  setScope,
  showPanel,
  initialTurn,
  focus,
  open,
  children,
}: {
  id: string
  topic: string
  scope: Scope
  setScope: (s: Scope) => void
  showPanel: (p: Panel) => void
  initialTurn?: number
  focus?: Focus
  open: (l: Location) => void
  children: React.ReactNode
}) {
  const base =
    'repos/' + id + '/questions' + (scope === 'repo' ? '' : '?topic=' + encodeURIComponent(topic))
  const draftKey = 'codemdr:draft:' + JSON.stringify([base, scope === 'node' ? focus?.node : null])
  const label = scope === 'repo' ? '仓库问题' : '知识点问题'
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const draft = drafts[draftKey] ?? sessionStorage.getItem(draftKey) ?? ''
  const [turns, setTurns] = useState<Turn[]>([])
  const [error, setError] = useState('')
  const [failed, setFailed] = useState<{ question: string; draftKey: string }>()
  const [request, setRequest] = useState(pending.get(base))
  const [reload, setReload] = useState(0)
  const [far, setFar] = useState(false)
  const scroll = useRef<HTMLDivElement>(null)
  const jump = useRef(initialTurn)
  const follow = useRef(false)
  const generation = useRef(0)
  useEffect(() => {
    const token = ++generation.current
    const work = pending.get(base)
    setError('')
    setFailed(undefined)
    setRequest(work)
    setTurns([])
    const history = work?.result ?? api<Turn[]>(base)
    history
      .then((v) => {
        if (generation.current === token) setTurns(v)
      })
      .catch((e) => {
        if (generation.current === token) {
          setError(String(e))
          setFailed(work)
        }
      })
      .finally(() => {
        if (generation.current === token) setRequest(undefined)
      })
    return () => {
      generation.current++
    }
  }, [base, reload])
  function updateDraft(value: string) {
    if (value) sessionStorage.setItem(draftKey, value)
    else sessionStorage.removeItem(draftKey)
    setDrafts((old) => ({ ...old, [draftKey]: value }))
  }
  function bottom() {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight
  }
  useLayoutEffect(() => {
    if (jump.current !== undefined && turns[jump.current]) {
      const message = scroll.current?.querySelectorAll<HTMLElement>('.turn')[jump.current]
      message?.scrollIntoView({ block: 'center' })
      jump.current = undefined
    } else if (follow.current) bottom()
  }, [turns, request])
  async function send() {
    const question = draft.trim()
    if (!question || pending.has(base)) return
    const token = ++generation.current
    const work = {
      question,
      draftKey,
      result: api<Turn[]>(base, {
        question,
        ...(scope === 'node' && focus ? { node: focus.node, step: focus.step } : {}),
      }),
    }
    pending.set(base, work)
    setRequest(work)
    setError('')
    setFailed(undefined)
    updateDraft('')
    follow.current = true
    try {
      const result = await work.result
      if (generation.current === token) setTurns(result)
    } catch (e) {
      if (!sessionStorage.getItem(draftKey)) {
        sessionStorage.setItem(draftKey, question)
        setDrafts((old) => ({ ...old, [draftKey]: question }))
      }
      if (generation.current === token) {
        setError(String(e))
        setFailed(work)
      }
    } finally {
      pending.delete(base)
      if (generation.current === token) setRequest(undefined)
    }
  }
  const visible =
    scope === 'node'
      ? turns.filter((t) => (t.nodeId ? t.nodeId === focus?.node : t.nodeTitle === focus?.title))
      : turns
  return (
    <div className="conversation">
      <div
        className="transcript"
        ref={scroll}
        onScroll={(e) => {
          const el = e.currentTarget,
            gap = el.scrollHeight - el.scrollTop - el.clientHeight
          follow.current = gap < 80
          setFar(gap > 300)
        }}
      >
        <div className="reading-column">
          {children}
          {visible.map((t, i) => (
            <article className="turn" key={i}>
              <div className="user-message">{t.question}</div>
              {t.nodeTitle && <small className="node-context">{t.nodeTitle}</small>}
              <Prose text={t.text} />
              <div className="citations">
                {t.refs.map((r, j) => (
                  <Citation key={j} refValue={r} open={open} />
                ))}
              </div>
              {t.uncertain && <small>部分依据待确认</small>}
              <CopyAnswer text={t.text} />
            </article>
          ))}
          {request?.draftKey === draftKey && (
            <article className="turn" aria-busy="true">
              <div className="user-message">{request.question}</div>
              <p role="status" className="text-muted-foreground">
                正在查证源码…
              </p>
            </article>
          )}
          {error && (!failed || failed.draftKey === draftKey) && (
            <p role="alert">
              {error}{' '}
              {failed ? (
                draft.trim() === failed.question && (
                  <Button variant="link" size="sm" onClick={() => void send()}>
                    重新发送
                  </Button>
                )
              ) : (
                <Button variant="link" size="sm" onClick={() => setReload((n) => n + 1)}>
                  重新加载对话
                </Button>
              )}
            </p>
          )}
        </div>
      </div>
      <footer className="composer-dock">
        <div className="dock-inner">
          {far && (
            <Button
              className="to-bottom round"
              size="icon-sm"
              variant="outline"
              aria-label="回到最新消息"
              onClick={bottom}
            >
              <ArrowDown />
            </Button>
          )}
          <Composer
            label={label}
            action={'提交' + label}
            value={draft}
            change={updateDraft}
            submit={() => void send()}
            busy={!!request}
            placeholder="询问有关源码的问题"
            trailing={
              <NativeSelect
                aria-label="提问范围"
                value={scope}
                size="sm"
                onChange={(e) => setScope(e.target.value as Scope)}
              >
                <NativeSelectOption value="repo">整个仓库</NativeSelectOption>
                <NativeSelectOption value="course">当前课程</NativeSelectOption>
                {focus && <NativeSelectOption value="node">{focus.title}</NativeSelectOption>}
              </NativeSelect>
            }
          >
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="课程工具">
                  <Plus />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="top">
                <DropdownMenuItem onSelect={() => showPanel('source')}>
                  <FileCode2 />
                  查看仓库源码
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => showPanel('diagram')}>
                  <Workflow />
                  打开课程图
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </Composer>
        </div>
      </footer>
    </div>
  )
}
