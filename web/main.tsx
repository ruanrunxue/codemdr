import React, { lazy, Suspense, useEffect, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  CircleUserRound,
  CodeXml,
  Ellipsis,
  FolderOpen,
  GalleryVerticalEnd,
  Library,
  Moon,
  PanelLeft,
  Plus,
  Puzzle,
  Search,
  Settings2,
  SquarePen,
  SquareTerminal,
  Sun,
} from 'lucide-react'
import { createRoot } from 'react-dom/client'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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
import { ImportDialog, ImportForm } from './ImportForm.tsx'
import { LibraryPage, repoLabel, type Destination, type Place } from './Library.tsx'
import { Settings, type Theme } from './Settings.tsx'
import { api } from './api.ts'
import { LearningSearch } from './LearningSearch.tsx'
import type { Location } from './Source.tsx'
import type { IndexState } from '../packages/workspace/indexing.ts'
import type { Repository } from '../packages/workspace/index.ts'
import './style.css'
import './reference.css'
const SourceBook = lazy(() => import('./SourceBook.tsx'))
const Workspace = lazy(() => import('./Workspace.tsx'))

const navigation = [
  { page: 'chat', label: '新建学习', icon: SquarePen },
  { page: 'gallery', label: '教学图库', icon: GalleryVerticalEnd },
  { page: 'tools', label: '教学工具', icon: Puzzle },
  { page: 'library', label: '仓库空间', icon: Library },
  { page: 'catalog', label: '探索课程', icon: BookOpen },
  { page: 'workbench', label: '源码工作台', icon: SquareTerminal },
  { page: 'settings', label: '设置', icon: Settings2 },
] as const

function preference(): Theme {
  const value = localStorage.getItem('codemdr-theme')
  return value === 'light' || value === 'dark' ? value : 'system'
}
function applyTheme(theme: Theme) {
  const dark =
    theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
  return dark
}

function Shell({
  repo,
  repos,
  root,
  select,
  target,
  error,
}: {
  repo: Repository | null
  repos: Repository[]
  root: string
  select: (r: Repository | null, target?: Destination) => void
  target?: Destination
  error: string
}) {
  const { open, setOpen, isMobile, setOpenMobile, toggleSidebar } = useSidebar()
  const [destination, setDestination] = useState(target)
  const [readingBook, setReadingBook] = useState(false)
  const [page, setPage] = useState<Place>('chat')
  const [fullNavigation, setFullNavigation] = useState(false)
  const [returnTo, setReturnTo] = useState<Place>('chat')
  const [modelVersion, setModelVersion] = useState(0)
  const [model, setModel] = useState<string>()
  const [modelsOpen, setModelsOpen] = useState(false)
  const [index, setIndex] = useState<IndexState>()
  const [lookup, setLookup] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importUrl, setImportUrl] = useState('')
  const [sourceRequest, setSourceRequest] = useState<Location>()
  const [theme, setTheme] = useState(preference)
  const [dark, setDark] = useState(document.documentElement.classList.contains('dark'))
  const course = useCourse(
    repo?.id,
    !readingBook && Boolean(index && index.status !== 'building'),
    modelVersion,
    target?.topic,
  )
  const appearance = page === 'settings' && ['workbench', 'library', 'tools'].includes(returnTo)
  const studio = ['workbench', 'library', 'tools'].includes(page) || appearance
  const railPlace = !studio && page !== 'chat'
  const compact = !isMobile && ((railPlace && !fullNavigation) || !open)
  const sidebarTitle =
    page === 'library'
      ? '仓库空间'
      : page === 'tools'
        ? '教学工具'
        : appearance
          ? '设置'
          : '源码工作台'
  function go(next: Place) {
    if (next === 'settings' && page !== next) setReturnTo(page)
    setOpenMobile(false)
    if (next !== 'chat') setDestination(undefined)
    setFullNavigation(false)
    setPage(next)
  }
  function navigate(r: Repository | null, destination?: Destination) {
    setLookup(false)
    setOpenMobile(false)
    setPage('chat')
    select(r, destination)
  }
  function choosePlace(next: Place) {
    if (next === 'chat') navigate(null)
    else go(next)
  }
  function changeTheme(next: Theme) {
    localStorage.setItem('codemdr-theme', next)
    setTheme(next)
    setDark(applyTheme(next))
  }
  useEffect(() => {
    const system = matchMedia('(prefers-color-scheme: dark)')
    function sync() {
      setDark(applyTheme(preference()))
    }
    system.addEventListener('change', sync)
    return () => system.removeEventListener('change', sync)
  }, [])
  function search() {
    setOpenMobile(false)
    setLookup(true)
  }
  function create() {
    setLookup(false)
    setOpenMobile(false)
    setImportUrl('')
    setImportOpen(true)
  }
  const coursesShown = page === 'chat' && repo && !compact
  const recent = (
    <SidebarGroup className="recent-repos">
      <SidebarGroupLabel>最近学习</SidebarGroupLabel>
      <SidebarMenu>
        {repos.map((r) => (
          <SidebarMenuItem key={r.id}>
            <SidebarMenuButton
              isActive={page === 'chat' && repo?.id === r.id}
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
  )
  const rail = (
    <nav className="workspace-rail" aria-label="工作区导航">
      {navigation
        .filter((n) => n.page !== 'settings')
        .map((n) => (
          <Button
            variant={page === n.page ? 'secondary' : 'ghost'}
            size="icon-sm"
            key={n.page}
            aria-label={n.label}
            title={n.label}
            onClick={() => choosePlace(n.page)}
          >
            <n.icon />
          </Button>
        ))}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon-sm" variant="ghost" aria-label="探索菜单" title="探索菜单">
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="right" align="start">
          {navigation
            .filter((n) => n.page !== 'chat')
            .map((n) => (
              <DropdownMenuItem key={n.page} onSelect={() => go(n.page)}>
                <n.icon />
                {n.label}
              </DropdownMenuItem>
            ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        className="rail-bottom"
        variant="ghost"
        size="icon-sm"
        aria-label="设置"
        title="设置"
        onClick={() => go('settings')}
      >
        <Settings2 />
      </Button>
    </nav>
  )
  return (
    <>
      <Sidebar collapsible="icon">
        {studio ? (
          <div className="studio-sidebar">
            {rail}
            {!compact && (
              <div className="secondary-sidebar">
                <SidebarHeader className="nav-head">
                  <strong>{sidebarTitle}</strong>
                  <Button size="icon-sm" variant="ghost" aria-label="搜索学习记录" onClick={search}>
                    <Search />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="收起侧栏"
                    onClick={toggleSidebar}
                  >
                    <PanelLeft />
                  </Button>
                </SidebarHeader>
                <SidebarContent>
                  <SidebarGroup>
                    {appearance ? (
                      <>
                        <SidebarMenuButton isActive onClick={() => go('settings')}>
                          <Sun />
                          外观
                        </SidebarMenuButton>
                        <SidebarMenuButton
                          onClick={() => {
                            setOpenMobile(false)
                            setModelsOpen(true)
                          }}
                        >
                          <CircleUserRound />
                          账户与模型
                        </SidebarMenuButton>
                      </>
                    ) : (
                      <SidebarMenuButton onClick={create}>
                        <Plus />
                        导入仓库
                      </SidebarMenuButton>
                    )}
                    <SidebarMenuButton onClick={() => go('library')}>
                      <FolderOpen />
                      全部仓库
                    </SidebarMenuButton>
                  </SidebarGroup>
                  {repos.length > 0 && recent}
                </SidebarContent>
                <SidebarFooter>
                  <SidebarMenuButton onClick={() => go('settings')}>
                    <Settings2 />
                    外观设置
                  </SidebarMenuButton>
                </SidebarFooter>
              </div>
            )}
          </div>
        ) : (
          <>
            <SidebarHeader className="nav-head">
              {!compact && <strong className="wordmark">codemdr</strong>}
              <Button
                size="icon-sm"
                variant="ghost"
                title={compact ? '展开侧栏' : '收起侧栏'}
                aria-label={compact ? '展开侧栏' : '收起侧栏'}
                onClick={() => {
                  if (railPlace && !isMobile) {
                    setFullNavigation(compact)
                    if (!open) setOpen(true)
                  } else toggleSidebar()
                }}
              >
                {compact ? <CodeXml /> : <PanelLeft />}
              </Button>
            </SidebarHeader>
            <SidebarContent>
              <SidebarGroup>
                <SidebarMenu>
                  {navigation.map((n) => (
                    <SidebarMenuItem key={n.page}>
                      <SidebarMenuButton
                        aria-label={n.label}
                        tooltip={n.label}
                        onClick={() => choosePlace(n.page)}
                      >
                        <n.icon />
                        {!compact && <span>{n.label}</span>}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      aria-label="搜索学习记录"
                      tooltip="搜索学习记录"
                      onClick={search}
                    >
                      <Search />
                      {!compact && <span>搜索学习记录</span>}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroup>
              {!compact && repos.length > 0 && recent}
              {coursesShown && (
                <CourseNav
                  id={repo.id}
                  course={course}
                  readingBook={readingBook}
                  setReadingBook={(value) => {
                    setReadingBook(value)
                    if (value) setOpenMobile(false)
                  }}
                  choose={(id) => {
                    setDestination(undefined)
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
            <SidebarFooter className="account-footer">
              {!compact && (
                <>
                  <strong>{model ? '教学模型' : '用自己的 AI 阅读源码'}</strong>
                  <p>{model ?? '通过 Pi 连接模型，生成课程并继续上次的学习。'}</p>
                </>
              )}
              <div>
                <Button
                  size={compact ? 'icon-sm' : 'sm'}
                  variant="secondary"
                  aria-label="配置 Pi 账户"
                  title="配置 Pi 账户"
                  onClick={() => {
                    setOpenMobile(false)
                    setModelsOpen(true)
                  }}
                >
                  {compact ? <CircleUserRound /> : model ? '管理模型' : '登录'}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title={dark ? '切换浅色外观' : '切换深色外观'}
                  aria-label={dark ? '切换浅色外观' : '切换深色外观'}
                  onClick={() => changeTheme(dark ? 'light' : 'dark')}
                >
                  {dark ? <Sun /> : <Moon />}
                </Button>
              </div>
            </SidebarFooter>
          </>
        )}
      </Sidebar>
      <SidebarInset
        className="app-main"
        data-place={page}
        data-studio={studio}
        data-compact={compact}
      >
        <header className="topbar" data-minimal={page !== 'chat' && page !== 'settings'}>
          {isMobile && (
            <Button variant="ghost" size="icon-sm" aria-label="展开侧栏" onClick={toggleSidebar}>
              <PanelLeft />
            </Button>
          )}
          {studio && compact && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="展开工作区侧栏"
              onClick={toggleSidebar}
            >
              <PanelLeft />
            </Button>
          )}
          {page === 'settings' && (
            <>
              <Button
                className="settings-back"
                size="icon-sm"
                variant="outline"
                aria-label="返回"
                onClick={() => go(returnTo)}
              >
                <ArrowLeft />
              </Button>
              <strong className="settings-title">设置</strong>
            </>
          )}
          <div className="account-actions" hidden={page !== 'chat'}>
            <Models
              version={modelVersion}
              open={modelsOpen}
              setOpen={setModelsOpen}
              onSelection={setModel}
              changed={() => setModelVersion((n) => n + 1)}
            />
            <Button
              className="pill"
              variant="outline"
              aria-label="打开仓库空间"
              onClick={() => go('library')}
            >
              仓库空间
            </Button>
          </div>
        </header>
        {error && <p role="alert">{error}</p>}
        {page === 'settings' ? (
          <Settings
            root={root}
            theme={theme}
            change={changeTheme}
            configure={() => setModelsOpen(true)}
            model={model}
            appearance={appearance}
          />
        ) : page !== 'chat' && page !== 'workbench' ? (
          <LibraryPage
            key={page}
            page={page}
            repos={repos}
            go={go}
            study={navigate}
            create={create}
            models={() => setModelsOpen(true)}
          />
        ) : page === 'chat' && repo && readingBook ? (
          <Suspense
            fallback={
              <p role="status" className="p-4">
                正在打开源码书…
              </p>
            }
          >
            <SourceBook
              id={repo.id}
              modelVersion={modelVersion}
              configure={() => setModelsOpen(true)}
            />
          </Suspense>
        ) : page === 'chat' && repo ? (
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
              initialPanel={
                course.current === (destination?.topic ?? 'overview')
                  ? destination?.panel
                  : undefined
              }
              initialTurn={course.current === destination?.topic ? destination.turn : undefined}
              configure={() => setModelsOpen(true)}
              modelVersion={modelVersion}
              status={<IndexStatus id={repo.id} changed={setIndex} />}
            />
          </Suspense>
        ) : (
          root && (
            <ImportForm
              key={page}
              workbench={page === 'workbench'}
              initialRoot={root}
              opened={navigate}
              library={() => go('library')}
              discover={() => go('catalog')}
              search={search}
              models={() => setModelsOpen(true)}
              model={model}
              modelChanged={() => setModelVersion((n) => n + 1)}
            />
          )
        )}
      </SidebarInset>
      {root && (
        <ImportDialog
          initialRoot={root}
          url={importUrl}
          setUrl={setImportUrl}
          show={importOpen}
          setShow={setImportOpen}
          opened={navigate}
        />
      )}
      {lookup && (
        <LearningSearch repos={repos} close={() => setLookup(false)} navigate={navigate} />
      )}
    </>
  )
}

function App() {
  const [repos, setRepos] = useState<Repository[]>([])
  const [session, setSession] = useState<{
    repo: Repository | null
    target?: Destination
    key: number
  }>({ repo: null, key: 0 })
  const [root, setRoot] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    api<Repository[]>('repos')
      .then((all) => {
        const visited = (r: Repository) => Number(localStorage.getItem('codemdr:visited:' + r.id))
        setRepos(all.sort((a, b) => visited(b) - visited(a)))
      })
      .catch((e) => setError(String(e)))
    api<{ root: string }>('config')
      .then((v) => setRoot(v.root))
      .catch((e) => setError(String(e)))
  }, [])
  function select(repo: Repository | null, target?: Destination) {
    setSession((old) => ({ repo, target, key: old.key + 1 }))
    if (repo) {
      localStorage.setItem('codemdr:visited:' + repo.id, String(Date.now()))
      setRepos((old) => [repo, ...old.filter((r) => r.id !== repo.id)])
    }
  }
  return (
    <SidebarProvider defaultOpen={!document.cookie.split('; ').includes('sidebar_state=false')}>
      <Shell
        key={session.key}
        repo={session.repo}
        target={session.target}
        repos={repos}
        root={root}
        select={select}
        error={error}
      />
    </SidebarProvider>
  )
}
applyTheme(preference())
createRoot(document.getElementById('root')!).render(<App />)
