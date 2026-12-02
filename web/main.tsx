import React, { lazy, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  CodeXml,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  SquarePen,
  Sun,
  FolderGit2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogHeader, DialogContent, DialogTitle } from '@/components/ui/dialog'
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarFooter,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarInset,
  useSidebar,
} from '@/components/ui/sidebar'
import { CourseNav, useCourse } from './Course.tsx'
import { IndexStatus } from './IndexStatus.tsx'
import { Models } from './Models.tsx'
import { ImportForm } from './ImportForm.tsx'

import { api } from './api.ts'
import type { Location } from './Source.tsx'
import type { IndexState } from '../packages/workspace/indexing.ts'
import type { Repository } from '../packages/workspace/index.ts'
import './style.css'
const Workspace = lazy(() => import('./Workspace.tsx'))

function repoLabel(r: Repository) {
  return (
    r.name +
    ' · ' +
    (new URL(r.url).pathname.split('/').filter(Boolean).slice(0, -1).join('/') ||
      new URL(r.url).host)
  )
}
function Shell({
  repo,
  repos,
  root,
  select,
  error,
}: {
  repo: Repository | null
  repos: Repository[]
  root: string
  select: (r: Repository | null) => void
  error: string
}) {
  const { open, isMobile, setOpenMobile, toggleSidebar } = useSidebar()
  const [modelVersion, setModelVersion] = useState(0)
  const [modelsOpen, setModelsOpen] = useState(false)
  const [index, setIndex] = useState<IndexState>()
  const [lookup, setLookup] = useState(false),
    [filter, setFilter] = useState('')
  const [sourceRequest, setSourceRequest] = useState<Location>()
  const [dark, setDark] = useState(document.documentElement.classList.contains('dark'))
  const course = useCourse(repo?.id, Boolean(index && index.status !== 'building'), modelVersion)
  function navigate(r: Repository | null) {
    setLookup(false)
    setOpenMobile(false)
    select(r)
  }
  function toggleTheme() {
    const next = !dark
    document.documentElement.classList.toggle('dark', next)
    localStorage.setItem('codemdr-theme', next ? 'dark' : 'light')
    setDark(next)
  }
  useEffect(() => {
    const theme = matchMedia('(prefers-color-scheme: dark)')
    function sync() {
      if (!localStorage.getItem('codemdr-theme')) {
        document.documentElement.classList.toggle('dark', theme.matches)
        setDark(theme.matches)
      }
    }
    theme.addEventListener('change', sync)
    return () => theme.removeEventListener('change', sync)
  }, [])
  return (
    <>
      <Sidebar>
        <SidebarHeader className="nav-head">
          <span className="brand-mark" title="codemdr">
            <CodeXml />
          </span>
          <Button size="icon-sm" variant="ghost" aria-label="收起侧栏" onClick={toggleSidebar}>
            <PanelLeftClose />
          </Button>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton onClick={() => navigate(null)}>
                  <SquarePen />
                  新建学习
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={() => {
                    setFilter('')
                    setOpenMobile(false)
                    setLookup(true)
                  }}
                >
                  <Search />
                  搜索学习记录
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
          {repos.length > 0 && (
            <SidebarGroup>
              <SidebarGroupLabel>最近学习</SidebarGroupLabel>
              <SidebarMenu>
                {repos.map((r) => (
                  <SidebarMenuItem key={r.id}>
                    <SidebarMenuButton
                      isActive={r.id === repo?.id}
                      aria-label={repoLabel(r)}
                      title={r.path}
                      onClick={() => navigate(r)}
                    >
                      <span>{r.name}</span>
                      <span className="repo-owner">
                        {new URL(r.url).pathname.split('/').filter(Boolean).slice(0, -1).join('/')}
                      </span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          )}
          {repo && (
            <CourseNav
              id={repo.id}
              course={course}
              choose={(id) => {
                setSourceRequest(undefined)
                setOpenMobile(false)
                void course.visit(id)
              }}
              open={(ref) => {
                setOpenMobile(false)
                setSourceRequest({ ...ref })
              }}
            />
          )}
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenuButton onClick={toggleTheme}>
            {dark ? <Sun /> : <Moon />}
            {dark ? '切换浅色外观' : '切换深色外观'}
          </SidebarMenuButton>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="app-main">
        <header className="topbar">
          {(!open || isMobile) && (
            <Button size="icon-sm" variant="ghost" aria-label="展开侧栏" onClick={toggleSidebar}>
              <PanelLeftOpen />
            </Button>
          )}
          <Models
            open={modelsOpen}
            setOpen={setModelsOpen}
            changed={() => setModelVersion((n) => n + 1)}
          />
          {isMobile && (
            <Button
              size="icon-sm"
              variant="ghost"
              className="ml-auto"
              aria-label="新建学习"
              onClick={() => navigate(null)}
            >
              <SquarePen />
            </Button>
          )}
        </header>
        {error && <p role="alert">{error}</p>}
        {repo ? (
          <Suspense
            fallback={
              <p role="status" className="p-4">
                正在打开课程…
              </p>
            }
          >
            <Workspace
              key={course.current}
              repo={repo}
              course={course}
              sourceRequest={sourceRequest}
              configure={() => setModelsOpen(true)}
              modelVersion={modelVersion}
              status={<IndexStatus id={repo.id} changed={setIndex} />}
            />
          </Suspense>
        ) : (
          root && <ImportForm initialRoot={root} opened={navigate} />
        )}
      </SidebarInset>
      <Dialog open={lookup} onOpenChange={setLookup}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>搜索学习记录</DialogTitle>
          </DialogHeader>
          <Input
            aria-label="搜索仓库"
            placeholder="输入仓库名称或所有者"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <div className="search-results">
            {repos
              .filter((r) => repoLabel(r).toLowerCase().includes(filter.toLowerCase()))
              .map((r) => (
                <Button variant="ghost" key={r.id} onClick={() => navigate(r)}>
                  <FolderGit2 />
                  {repoLabel(r)}
                </Button>
              ))}
            {!repos.some((r) => repoLabel(r).toLowerCase().includes(filter.toLowerCase())) && (
              <p>没有匹配的学习记录。</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

function App() {
  const [repos, setRepos] = useState<Repository[]>([]),
    [repo, setRepo] = useState<Repository | null>(null),
    [root, setRoot] = useState(''),
    [error, setError] = useState('')
  const [homeVersion, setHomeVersion] = useState(0)
  useEffect(() => {
    api<Repository[]>('repos')
      .then((all) => {
        const visited = new Map(
          all.map((r) => [r.id, Number(localStorage.getItem('codemdr:visited:' + r.id))]),
        )
        setRepos(all.sort((a, b) => visited.get(b.id)! - visited.get(a.id)!))
      })
      .catch((e) => setError(String(e)))
    api<{ root: string }>('config')
      .then((v) => setRoot(v.root))
      .catch((e) => setError(String(e)))
  }, [])
  function select(r: Repository | null) {
    setRepo(r)
    if (r) {
      localStorage.setItem('codemdr:visited:' + r.id, String(Date.now()))
      setRepos((old) => [r, ...old.filter((x) => x.id !== r.id)])
    } else setHomeVersion((v) => v + 1)
  }
  return (
    <SidebarProvider defaultOpen={!document.cookie.split('; ').includes('sidebar_state=false')}>
      <Shell
        key={repo?.id ?? homeVersion}
        repo={repo}
        repos={repos}
        root={root}
        select={select}
        error={error}
      />
    </SidebarProvider>
  )
}
document.documentElement.classList.toggle(
  'dark',
  (localStorage.getItem('codemdr-theme') ??
    (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark',
)
createRoot(document.getElementById('root')!).render(<App />)
