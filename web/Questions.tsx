import React, { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Field, FieldLabel } from '@/components/ui/field'
import { api } from './api.ts'
import type { Turn } from '../server/questions.ts'
import type { Location } from './Source.tsx'
import type { Ref } from '../packages/teaching/grounding.ts'
export function Citation({ refValue, open }: { refValue: Ref; open: (l: Location) => void }) {
  return (
    <Button size="sm" variant="link" onClick={() => open(refValue)}>
      {refValue.path}:{refValue.line}
      {refValue.end && refValue.end !== refValue.line ? '–' + refValue.end : ''}
    </Button>
  )
}
export function Questions({
  id,
  open,
  topic,
  node,
  step,
}: {
  id: string
  topic?: string
  node?: string
  step?: number
  open: (l: Location) => void
}) {
  const base = 'repos/' + id + '/questions' + (topic ? '?topic=' + encodeURIComponent(topic) : '')
  const label = topic ? '知识点问题' : '仓库问题'
  const [turns, setTurns] = useState<Turn[]>([]),
    [value, setValue] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    api<Turn[]>(base)
      .then((v) => active && setTurns(v))
      .catch((e) => active && setError(String(e)))
    return () => {
      active = false
    }
  }, [base])
  return (
    <section className="my-6">
      <h2>{topic ? '知识点追问' : '仓库问答'}</h2>
      {turns.map((t, i) => (
        <article key={i} className="my-4 border-l-2 pl-4">
          {t.nodeTitle && <p className="text-sm text-muted-foreground">{t.nodeTitle}</p>}
          <strong>{t.question}</strong>
          <p className="whitespace-pre-wrap">{t.text}</p>
          {t.refs.map((r, j) => (
            <Citation key={j} refValue={r} open={open} />
          ))}
          {t.uncertain && <span>部分依据待确认</span>}
        </article>
      ))}
      <form
        className="mt-4 grid gap-3"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError('')
          try {
            setTurns(await api<Turn[]>(base, { question: value, node, step }))
            setValue('')
          } catch (e) {
            setError(String(e))
          } finally {
            setBusy(false)
          }
        }}
      >
        <Field>
          <FieldLabel htmlFor={label}>{label}</FieldLabel>
          <Textarea id={label} required value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Button className="justify-self-start" disabled={busy}>
          {busy ? '正在查证…' : '提交' + label}
        </Button>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
