import { Course } from './Course.tsx'
import { Questions } from './Questions.tsx'
import { IndexStatus } from './IndexStatus.tsx'
import type { IndexState } from '../packages/workspace/indexing.ts'
import { Models } from './Models.tsx'
import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  SidebarProvider,
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarInset,
  SidebarTrigger,
} from '@/components/ui/sidebar'
import { api } from './api.ts'
import { ImportForm } from './ImportForm.tsx'
import { Source, type Location } from './Source.tsx'
import type { Repository } from '../packages/workspace/index.ts'
import './style.css'

function App() {
  const [index, setIndex] = useState<IndexState>()
  const [modelVersion, setModelVersion] = useState(0)
  const [repos, setRepos] = useState<Repository[]>([])
  useEffect(() => {
    api<Repository[]>('repos')
      .then(setRepos)
      .catch((e) => setError(String(e)))
  }, [])
  const [root, setRoot] = useState(''),
    [repo, setRepo] = useState<Repository | null>(null),
    [error, setError] = useState(''),
    [location, setLocation] = useState<Location | null>(null)
  useEffect(() => {
    api<{ root: string }>('config')
      .then((v) => setRoot(v.root))
      .catch((e) => setError(String(e)))
  }, [])
  function select(r: Repository | null) {
    setRepo(r)
    setLocation(null)
    setIndex(undefined)
    if (r) setRepos((all) => [r, ...all.filter((v) => v.id !== r.id)])
  }
  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>工作区</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton onClick={() => select(null)}>＋ 导入代码仓</SidebarMenuButton>
              </SidebarMenuItem>
              {repos.map((r) => (
                <SidebarMenuItem key={r.id}>
                  <SidebarMenuButton title={r.path} onClick={() => select(r)}>
                    {r.name} ·{' '}
                    {new URL(r.url).pathname.split('/').filter(Boolean).slice(0, -1).join('/') ||
                      new URL(r.url).host}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
      <SidebarInset>
        <header className="brand">
          <SidebarTrigger />
          <b>codemdr</b>
          <span>源码学习工作台</span>
          <Models changed={() => setModelVersion((v) => v + 1)} />
        </header>
        <div className="p-5 md:p-12">
          {error && <p role="alert">{error}</p>}
          {repo ? (
            <React.Fragment key={repo.id}>
              <h1>{repo.name}</h1>
              <IndexStatus id={repo.id} changed={setIndex} />
              <Course
                id={repo.id}
                modelVersion={modelVersion}
                ready={Boolean(index && index.status !== 'building')}
                open={setLocation}
              />
              <Source repo={repo} location={location} open={setLocation} />
              <Questions id={repo.id} open={setLocation} />
            </React.Fragment>
          ) : (
            root && <ImportForm initialRoot={root} opened={select} />
          )}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
