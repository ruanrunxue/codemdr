import React, { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'
import { Field, FieldLabel } from '@/components/ui/field'
import { api } from './api.ts'
import type { ModelChoice, Teacher } from '../packages/teaching/model.ts'
type Choices = Awaited<ReturnType<Teacher['choices']>>
type Login = {
  id: string
  status: string
  message: string
  url?: string
  prompt?: string
  promptId?: string
  secret?: boolean
  options?: { id: string; label: string }[]
}
export function Models({
  changed,
  open,
  setOpen,
}: {
  changed: () => void
  open: boolean
  setOpen: (value: boolean) => void
}) {
  const [choices, setChoices] = useState<Choices>(),
    [selected, setSelected] = useState(''),
    [provider, setProvider] = useState('openai-codex:oauth'),
    [login, setLogin] = useState<Login | null>(null),
    [value, setValue] = useState(''),
    [error, setError] = useState('')
  const refresh = () =>
    api<Choices>('models').then((data) => {
      setChoices(data)
      setSelected(JSON.stringify(data.selected ?? data.available[0]) || '')
    })
  useEffect(() => {
    refresh().catch((e) => setError(String(e)))
  }, [open])
  useEffect(() => {
    if (!open || login?.status !== 'pending') return
    const timer = setInterval(
      () =>
        api<Login>('login/' + login.id)
          .then((l) => {
            setLogin(l)
            if (l.status === 'done') void refresh()
          })
          .catch((e) => setError(String(e))),
      700,
    )
    return () => clearInterval(timer)
  }, [open, login?.status, login?.id])
  useEffect(() => {
    setValue('')
  }, [login?.id, login?.promptId])
  const run = (fn: () => Promise<unknown>) => {
    setError('')
    fn().catch((e) => setError(String(e)))
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" className="model-picker" aria-label="教学模型" title="选择教学模型">
          {choices?.selected?.id ?? 'codemdr'} <ChevronDown />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>教学模型</DialogTitle>
          <DialogDescription>通过 Pi 登录，模型配置可用于所有工作区。</DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="provider">登录方式</FieldLabel>
          <NativeSelect
            id="provider"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
          >
            {choices?.providers.map((p) => (
              <NativeSelectOption key={p.id + p.type} value={p.id + ':' + p.type}>
                {p.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Button
          variant="outline"
          onClick={() =>
            run(async () => {
              const [id, type] = provider.split(':')
              setValue('')
              setLogin(await api<Login>('login', { provider: id, type }))
            })
          }
        >
          开始登录
        </Button>
        {login && (
          <div>
            {login.message}{' '}
            {login.status === 'pending' && (
              <Button
                variant="ghost"
                onClick={() =>
                  run(async () => {
                    await api('login/' + login.id + '/cancel', {})
                    setLogin(null)
                    setValue('')
                  })
                }
              >
                取消登录
              </Button>
            )}{' '}
            {login.status === 'pending' && login.url && (
              <a className="underline" target="_blank" rel="noreferrer" href={login.url}>
                打开授权页面
              </a>
            )}
            {login.status === 'pending' && login.prompt && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  run(async () => {
                    await api('login/' + login.id + '/answer', { promptId: login.promptId, value })
                    setValue('')
                  })
                }}
              >
                <FieldLabel htmlFor="auth-value">{login.prompt}</FieldLabel>
                {login.options ? (
                  <NativeSelect
                    id="auth-value"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                  >
                    <NativeSelectOption value="">选择</NativeSelectOption>
                    {login.options.map((o) => (
                      <NativeSelectOption key={o.id} value={o.id}>
                        {o.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                ) : (
                  <Input
                    id="auth-value"
                    type={login.secret ? 'password' : 'text'}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                  />
                )}
                <Button>提交</Button>
              </form>
            )}
          </div>
        )}
        <Field>
          <FieldLabel htmlFor="model">可用模型</FieldLabel>
          <NativeSelect id="model" value={selected} onChange={(e) => setSelected(e.target.value)}>
            {choices?.available.map((m) => (
              <NativeSelectOption key={JSON.stringify(m)} value={JSON.stringify(m)}>
                {m.provider} / {m.id}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Button
          disabled={!selected}
          onClick={() =>
            run(async () => {
              await api('models/select', JSON.parse(selected) as ModelChoice)
              setOpen(false)
              changed()
            })
          }
        >
          使用此模型
        </Button>
        {error && <p role="alert">{error}</p>}
      </DialogContent>
    </Dialog>
  )
}
