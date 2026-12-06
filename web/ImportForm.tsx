import React, { useEffect, useState } from 'react'
import {
  BookOpen,
  Cloud,
  FolderOpen,
  Library,
  ListTree,
  Plus,
  Search,
  SquareTerminal,
  Workflow,
} from 'lucide-react'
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
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { WorkbenchModelPicker } from './Models.tsx'
import { Composer } from './Composer.tsx'
import { api } from './api.ts'
import type { Repository } from '../packages/workspace/index.ts'

export function ImportDialog({
  initialRoot,
  opened,
  url,
  setUrl,
  show,
  setShow,
}: {
  initialRoot: string
  opened: (r: Repository) => void
  url: string
  setUrl: (url: string) => void
  show: boolean
  setShow: (open: boolean) => void
}) {
  const [root, setRoot] = useState(initialRoot)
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
    <Dialog
      open={show}
      onOpenChange={(v) => {
        if (!busy) setShow(v)
      }}
    >
      <DialogContent className="import-dialog">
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
  )
}

export function ImportForm({
  initialRoot,
  opened,
  workbench,
  library,
  discover,
  search,
  models,
  model,
  modelChanged,
}: {
  initialRoot: string
  opened: (r: Repository) => void
  workbench: boolean
  library: () => void
  discover: () => void
  search: () => void
  models: () => void
  modelChanged: () => void
  model?: string
}) {
  const [url, setUrl] = useState('')
  const [show, setShow] = useState(false)
  return (
    <div className={workbench ? 'workbench' : 'welcome'}>
      <div className="welcome-inner">
        {workbench && <SquareTerminal className="workbench-mark" />}
        <h1>{workbench ? '我们要研究哪个仓库？' : '今天想读哪个代码仓？'}</h1>
        <div className="import-dock">
          {workbench && (
            <Button variant="secondary" className="environment" onClick={() => setShow(true)}>
              <Cloud /> 本地工作区
            </Button>
          )}
          <Composer
            label="仓库链接"
            placeholder={workbench ? '输入要研究的仓库链接' : '粘贴一个代码仓库链接'}
            value={url}
            change={setUrl}
            submit={() => setShow(true)}
            action="预览下载位置"
            expanded={workbench}
            trailing={
              workbench ? (
                <WorkbenchModelPicker model={model} configure={models} changed={modelChanged} />
              ) : (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  type="button"
                  aria-label="查找本地仓库"
                  title="查找本地仓库"
                  onClick={search}
                >
                  <Search />
                </Button>
              )
            }
          >
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  type="button"
                  aria-label="学习工具"
                  title="学习工具"
                >
                  <Plus />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className={workbench ? 'workbench-tools-menu' : 'home-tools-menu'}
                align="start"
                alignOffset={-10}
                sideOffset={workbench ? 74 : 8}
                side={workbench ? 'top' : 'bottom'}
              >
                <DropdownMenuItem onSelect={() => setShow(true)}>
                  <FolderOpen />
                  选择工作区
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={library}>
                  <Library />
                  打开本地仓库
                </DropdownMenuItem>
                {workbench && (
                  <DropdownMenuItem onSelect={search}>
                    <Search />
                    搜索学习记录
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={discover}>
                  <ListTree />
                  探索课程
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={models}>
                  <Workflow />
                  选择教学模型
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {workbench && (
              <span className="workbench-mode">
                <BookOpen /> 源码阅读
              </span>
            )}
          </Composer>
        </div>
        {!workbench && (
          <Button className="welcome-suggestion" variant="outline" onClick={discover}>
            有哪些课程可以学习？
          </Button>
        )}
      </div>
      {!workbench && (
        <footer className="welcome-footer">
          课程由 Pi 根据仓库源码生成，可通过源码引用核对讲解。
        </footer>
      )}
      <ImportDialog
        initialRoot={initialRoot}
        opened={opened}
        url={url}
        setUrl={setUrl}
        show={show}
        setShow={setShow}
      />
    </div>
  )
}
