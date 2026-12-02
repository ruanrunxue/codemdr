import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FieldGroup, Field, FieldLabel } from '@/components/ui/field'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { api } from './api.ts'
import type { Repository } from '../packages/workspace/index.ts'

export function ImportForm({
  initialRoot,
  opened,
}: {
  initialRoot: string
  opened: (r: Repository) => void
}) {
  const [url, setUrl] = useState(''),
    [root, setRoot] = useState(initialRoot)
  const [destination, setDestination] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (destination) opened(await api<Repository>('import', { url, root, destination }))
      else setDestination((await api<{ path: string }>('preview', { url, root })).path)
    } catch (e) {
      setError(String(e))
      setDestination('')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="import" onSubmit={submit}>
      <h1>导入代码仓</h1>
      <p className="mb-8 text-muted-foreground">选择想读的开源项目，在本地工作区打开它的源码。</p>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="repo-url">仓库链接</FieldLabel>
          <Input
            id="repo-url"
            required
            type="url"
            placeholder="https://github.com/owner/repository"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value)
              setDestination('')
            }}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="workspace-root">工作区目录</FieldLabel>
          <Input
            id="workspace-root"
            required
            value={root}
            onChange={(e) => {
              setRoot(e.target.value)
              setDestination('')
            }}
          />
        </Field>
      </FieldGroup>
      {destination && (
        <Alert className="mt-4">
          <AlertDescription>
            下载位置<code>{destination}</code>
          </AlertDescription>
        </Alert>
      )}
      <Button className="mt-5" disabled={busy}>
        {busy ? '处理中…' : destination ? '确认下载' : '预览下载位置'}
      </Button>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </form>
  )
}
