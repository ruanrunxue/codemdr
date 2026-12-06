import React, { useEffect, useState } from 'react'
import { ChevronDown, Check, KeyRound, Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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
  onSelection,
  version,
}: {
  onSelection: (id: string | undefined) => void
  version: number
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
      onSelection(data.selected?.id)
      setChoices(data)
      setSelected(JSON.stringify(data.selected ?? data.available[0]) || '')
    })
  useEffect(() => {
    refresh().catch((e) => setError(String(e)))
  }, [open, version])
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
        <Button className="account-action" aria-label="教学模型" title="选择教学模型">
          {choices?.selected?.id ?? '登录'}
        </Button>
      </DialogTrigger>
      <DialogContent className="account-dialog max-h-[90dvh] overflow-y-auto">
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
          <KeyRound /> 开始登录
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

export function WorkbenchModelPicker({
  model,
  configure,
  changed,
}: {
  model?: string
  configure: () => void
  changed: () => void
}) {
  const [choices, setChoices] = useState<Choices>()
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    let active = true
    setError('')
    api<Choices>('models')
      .then((data) => {
        if (active) setChoices(data)
      })
      .catch((e) => {
        if (active) setError(String(e))
      })
    return () => {
      active = false
    }
  }, [open])
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="sm" aria-label="切换工作台模型">
          {model ?? '教学模型'} <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" className="model-menu">
        {choices?.available.map((m) => (
          <DropdownMenuItem
            key={JSON.stringify(m)}
            onSelect={async (e) => {
              e.preventDefault()
              try {
                await api('models/select', m)
                changed()
                setOpen(false)
              } catch (err) {
                setError(String(err))
              }
            }}
          >
            {m.provider} / {m.id}
            {m.provider === choices.selected?.provider && m.id === choices.selected?.id && (
              <Check />
            )}
          </DropdownMenuItem>
        ))}
        {!!choices?.available.length && <DropdownMenuSeparator />}
        <DropdownMenuItem onSelect={configure}>
          <Settings2 />
          登录与模型设置
        </DropdownMenuItem>
        {error && <p role="alert">{error}</p>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
