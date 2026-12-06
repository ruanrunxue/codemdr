import React, { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  BookOpenText,
  Boxes,
  Check,
  FileCode2,
  FolderGit2,
  FolderOpen,
  GitBranch,
  GitCommitHorizontal,
  Grid2X2,
  Layers,
  List,
  Plus,
  Search,
  Sparkles,
  Workflow,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api } from './api.ts'
import type { LibraryLesson } from '../server/library.ts'
import type { Repository } from '../packages/workspace/index.ts'
import type { Panel } from './ReadingPanel.tsx'

export type Place = 'chat' | 'workbench' | 'catalog' | 'gallery' | 'library' | 'tools' | 'settings'
export type Destination = {
  topic?: string
  panel?: Panel
  turn?: { index: number; scope: 'repo' | 'course' }
}
export function repoLabel(repo: Repository) {
  const url = new URL(repo.url)
  return (
    repo.name + ' · ' + (url.pathname.split('/').filter(Boolean).slice(0, -1).join('/') || url.host)
  )
}

export function SearchField({
  value,
  change,
  label,
}: {
  value: string
  change: (s: string) => void
  label: string
}) {
  return (
    <label className="search-field">
      <Search />
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  )
}
type Tab = [value: string, label: string]
export function Filters({
  items,
  value,
  change,
  label,
}: {
  items: Tab[]
  value: string
  change: (s: string) => void
  label: string
}) {
  return (
    <Tabs value={value} onValueChange={change}>
      <TabsList className="filter-tabs" aria-label={label}>
        {items.map(([v, name]) => (
          <TabsTrigger value={v} key={v}>
            {name}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

const toolList = [
  { name: 'Pi', hint: '授权与教学模型', icon: Sparkles, color: 'violet', action: 'model' },
  { name: 'Git', hint: '浅克隆默认分支', icon: GitBranch, color: 'orange', action: 'import' },
  { name: 'CodeGraph', hint: '在本机索引源码', icon: Boxes, color: 'blue', action: 'repo' },
  {
    name: 'draw.io',
    hint: '查看源码关系与流程图',
    icon: Workflow,
    color: 'amber',
    action: 'gallery',
  },
] as const

export function LibraryPage({
  page,
  repos,
  study,
  go,
  create,
  models,
}: {
  page: 'catalog' | 'gallery' | 'library' | 'tools'
  repos: Repository[]
  study: (r: Repository, target?: Destination) => void
  go: (page: Place) => void
  create: () => void
  models: () => void
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [grid, setGrid] = useState(false)
  const [lessons, setLessons] = useState<LibraryLesson[]>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (page !== 'catalog' && page !== 'gallery') return
    let active = true
    setError('')
    api<LibraryLesson[]>('library')
      .then((rows) => {
        if (active) setLessons(rows)
      })
      .catch((e) => {
        if (active) setError(String(e))
      })
    return () => {
      active = false
    }
  }, [page, attempt])
  const matches = (text: string) => text.toLowerCase().includes(query.trim().toLowerCase())
  const title = { library: '全部仓库', gallery: '教学图', catalog: '探索课程', tools: '教学工具' }[
    page
  ]
  const visibleRepos = repos.filter((r) => matches(repoLabel(r) + ' ' + r.path))
  const repoById = new Map(repos.map((r) => [r.id, r]))
  const kept = (lessons ?? []).filter((l) => {
    const repo = repoById.get(l.repoId)
    return (
      repo &&
      matches([l.title, l.reason, l.theme, repo.name].join(' ')) &&
      (filter === 'all' ||
        (filter === 'overview' && l.topic === 'overview') ||
        (filter === 'flow' && l.topic !== 'overview') ||
        (filter === 'saved' && l.drawn) ||
        (filter === 'visited' && l.visited))
    )
  })
  const tabs: Tab[] =
    page === 'gallery'
      ? [
          ['all', '全部'],
          ['overview', '项目概览'],
          ['flow', '源码流程'],
          ['saved', '已绘制'],
        ]
      : [
          ['all', '全部课程'],
          ['overview', '项目概览'],
          ['flow', '源码知识点'],
          ['visited', '已读'],
        ]
  function openLesson(l: LibraryLesson) {
    const repo = repoById.get(l.repoId)
    if (repo) study(repo, { topic: l.topic, panel: page === 'gallery' ? 'diagram' : undefined })
  }
  function empty(message: string) {
    return (
      <div className="collection-empty">
        <FolderOpen />
        <p>{message}</p>
        {!repos.length && (
          <Button variant="outline" onClick={create}>
            <Plus />
            导入仓库
          </Button>
        )}
      </div>
    )
  }
  const searching = query.trim() !== '' || filter !== 'all'
  return (
    <section className={'collection-scroll collection-' + page}>
      <div className="collection-inner">
        {page === 'catalog' && (
          <div className="catalog-resume">
            <BookOpenText />
            <span>
              <strong>{repos[0] ? '继续学习 ' + repos[0].name : '从第一个仓库开始'}</strong>
              <small>{repos[0]?.path ?? '导入仓库后，Pi 会根据源码规划学习路线。'}</small>
            </span>
            <Button className="pill" onClick={() => (repos[0] ? study(repos[0]) : create())}>
              {repos[0] ? '打开课程' : '导入仓库'}
            </Button>
          </div>
        )}
        <header className="collection-heading">
          <h1>{title}</h1>
          <div className="collection-actions">
            {page !== 'gallery' && (
              <SearchField
                value={query}
                change={setQuery}
                label={page === 'library' ? '搜索本地仓库' : '搜索' + title}
              />
            )}
            {page === 'library' && (
              <Button className="pill" onClick={create}>
                <Plus />
                创建
              </Button>
            )}
          </div>
        </header>
        {page === 'library' ? (
          <>
            <div className="section-controls">
              <span className="selected-pill">本地仓库</span>
              <div className="view-toggle">
                {(
                  [
                    [Grid2X2, true, '网格视图'],
                    [List, false, '列表视图'],
                  ] as const
                ).map(([Icon, value, label]) => {
                  return (
                    <Button
                      variant={grid === value ? 'secondary' : 'ghost'}
                      size="icon-sm"
                      aria-label={label}
                      aria-pressed={grid === value}
                      key={label}
                      onClick={() => setGrid(value)}
                    >
                      <Icon />
                    </Button>
                  )
                })}
              </div>
            </div>
            <div className={grid ? 'repo-grid' : 'repo-list'}>
              {visibleRepos.map((r) => (
                <Button variant="ghost" key={r.id} onClick={() => study(r)}>
                  <span className="row-icon">
                    <FolderGit2 />
                  </span>
                  <span className="row-text">
                    <strong>{repoLabel(r)}</strong>
                    <small>{r.path}</small>
                  </span>
                  <span className="repo-sha">
                    <GitCommitHorizontal />
                    {r.sha.slice(0, 7)}
                  </span>
                </Button>
              ))}
            </div>
            {!visibleRepos.length && empty(searching ? '没有匹配的仓库' : '还没有本地仓库')}
          </>
        ) : page === 'tools' ? (
          <>
            <p className="section-subtitle">用于下载仓库、理解源码和讲解课程的本地工具。</p>
            <h2>已接入</h2>
            <div className="directory-grid">
              {toolList
                .filter((t) => matches(t.name + t.hint))
                .map((t) => (
                  <Button
                    key={t.name}
                    variant="ghost"
                    className="directory-row"
                    onClick={() => {
                      if (t.action === 'model') models()
                      if (t.action === 'import') create()
                      if (t.action === 'repo') go('library')
                      if (t.action === 'gallery') go('gallery')
                    }}
                  >
                    <span className={'tool-icon ' + t.color}>
                      <t.icon />
                    </span>
                    <span className="row-text">
                      <strong>{t.name}</strong>
                      <small>{t.hint}</small>
                    </span>
                    <ArrowUpRight />
                  </Button>
                ))}
            </div>
            {!toolList.some((t) => matches(t.name + t.hint)) && empty('没有匹配的工具')}
          </>
        ) : (
          <>
            {page === 'catalog' && (
              <p className="section-subtitle">从项目概览开始，按知识点阅读自己的代码仓。</p>
            )}
            <Filters items={tabs} value={filter} change={setFilter} label={title + '分类'} />
            {error ? (
              <p role="alert">
                {error}{' '}
                <Button variant="link" onClick={() => setAttempt((n) => n + 1)}>
                  重试
                </Button>
              </p>
            ) : !lessons ? (
              <p role="status">正在读取课程…</p>
            ) : !kept.length ? (
              empty(searching ? '没有符合条件的内容' : '导入仓库后，这里会显示它的课程和教学图。')
            ) : page === 'gallery' ? (
              <div className="gallery-grid">
                {kept.map((l) => {
                  const order = lessons.indexOf(l)
                  const cover =
                    l.topic === 'overview'
                      ? 'architecture'
                      : ['branch', 'guide', 'layers'][(Math.max(order, 1) - 1) % 3]
                  return (
                    <Button
                      variant="ghost"
                      className="gallery-card"
                      key={l.repoId + l.topic}
                      onClick={() => openLesson(l)}
                    >
                      <img
                        alt=""
                        loading={order < 10 ? 'eager' : 'lazy'}
                        className="cover-image"
                        src={'/gallery/' + cover + '.webp'}
                      />
                      <span className="cover-caption">
                        <small>
                          {repoById.get(l.repoId)?.name} ·{' '}
                          {l.topic === 'overview' ? '模块图' : '流程图'}
                        </small>
                        <strong>{l.title}</strong>
                      </span>
                    </Button>
                  )
                })}
              </div>
            ) : (
              [...new Set(kept.map((l) => l.theme))].map((theme) => (
                <section key={theme}>
                  <h2>{theme}</h2>
                  <div className="directory-grid">
                    {kept
                      .filter((l) => l.theme === theme)
                      .map((l) => {
                        const Icon = l.topic === 'overview' ? Layers : FileCode2
                        return (
                          <Button
                            variant="ghost"
                            className="directory-row"
                            key={l.repoId + l.topic}
                            onClick={() => openLesson(l)}
                          >
                            <span className="tool-icon">
                              <Icon />
                            </span>
                            <span className="row-text">
                              <strong>{l.title}</strong>
                              <small>{l.reason}</small>
                              <small>{repoById.get(l.repoId)?.name}</small>
                            </span>
                            {l.visited && <Check aria-label="已读" />}
                          </Button>
                        )
                      })}
                  </div>
                </section>
              ))
            )}
          </>
        )}
      </div>
      {page === 'gallery' && (
        <div className="gallery-dock">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="从新仓库绘图"
            title="从新仓库绘图"
            onClick={create}
          >
            <Plus />
          </Button>
          <Input
            aria-label="搜索教学图"
            placeholder="查找仓库里的教学图"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Search aria-hidden="true" />
        </div>
      )}
    </section>
  )
}
