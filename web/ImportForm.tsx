import React, { useEffect, useState } from 'react'
import { FolderOpen, GitBranch, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldLabel } from '@/components/ui/field'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogFooter,
} from '@/components/ui/dialog'
import { Composer } from './Composer.tsx'
import { api } from './api.ts'
import type { Repository } from '../packages/workspace/index.ts'

export function ImportForm({
  initialRoot,
  opened,
}: {
  initialRoot: string
  opened: (r: Repository) => void
}) {
  const [url, setUrl] = useState('')
  const [root, setRoot] = useState(initialRoot)
  const [show, setShow] = useState(false)
  const [plan, setPlan] = useState<{ path: string; previous?: Repository }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const link = url.trim()
  useEffect(() => {
    setPlan(undefined)
    setError('')
    if (!show || !link || !root.trim()) return
    let active = true
    const timer = setTimeout(() => {
      api<{ path: string; previous?: Repository }>('preview', { url: link, root })
        .then((p) => {
          if (active) setPlan(p)
        })
        .catch((e) => {
          if (active) setError(String(e))
        })
    }, 120)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [show, link, root])
  async function confirm() {
    if (!plan || busy) return
    setBusy(true)
    try {
      opened(await api<Repository>('import', { url: link, root, destination: plan.path }))
    } catch (e) {
      setError(String(e))
      setPlan(await api<{ path: string }>('preview', { url: link, root }).catch(() => undefined))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="welcome">
      <div className="welcome-inner">
        <h1>今天想读哪个代码仓？</h1>
        <Composer
          label="仓库链接"
          placeholder="粘贴一个代码仓库链接"
          value={url}
          change={setUrl}
          submit={() => setShow(true)}
          action="预览下载位置"
        >
          <Button
            size="icon-sm"
            variant="ghost"
            className="round"
            type="button"
            aria-label="选择工作区"
            title="选择工作区"
            onClick={() => setShow(true)}
          >
            <Plus />
          </Button>
          <span className="composer-hint">
            <GitBranch />
            代码仓
          </span>
        </Composer>
        <Dialog
          open={show}
          onOpenChange={(v) => {
            if (!busy) setShow(v)
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>确认本地工作区</DialogTitle>
              <DialogDescription>仓库将下载到这个目录，供本地索引和阅读。</DialogDescription>
            </DialogHeader>
            <Field>
              <FieldLabel htmlFor="import-url">仓库地址</FieldLabel>
              <Input
                id="import-url"
                type="url"
                value={url}
                disabled={busy}
                onChange={(e) => {
                  setPlan(undefined)
                  setUrl(e.target.value)
                }}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="workspace-root">工作区目录</FieldLabel>
              <Input
                id="workspace-root"
                value={root}
                disabled={busy}
                onChange={(e) => {
                  setPlan(undefined)
                  setRoot(e.target.value)
                }}
              />
            </Field>
            {plan && (
              <div className="destination">
                <FolderOpen />
                <div>
                  <span>{plan.previous ? '已有本地副本' : '下载位置'}</span>
                  <code>{plan.path}</code>
                </div>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            <DialogFooter>
              <Button variant="ghost" disabled={busy} onClick={() => setShow(false)}>
                取消
              </Button>
              <Button disabled={!plan || busy} onClick={() => void confirm()}>
                {busy ? '正在打开仓库…' : plan?.previous ? '打开已有仓库' : '确认下载'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}
