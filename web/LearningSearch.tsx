import React, { useState, useEffect } from 'react'
import { BookOpen, FolderGit2, MessageCircle } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Filters, repoLabel, type Destination } from './Library.tsx'
import { api } from './api.ts'
import type { Repository } from '../packages/workspace/index.ts'
import type { ChatMatch } from '../packages/learning-records/index.ts'
import type { LibraryLesson } from '../server/library.ts'

export function LearningSearch({
  repos,
  close,
  navigate,
}: {
  repos: Repository[]
  close: () => void
  navigate: (r: Repository, dest?: Destination) => void
}) {
  const [filter, setFilter] = useState('')
  const [category, setCategory] = useState('all')
  const [lessons, setLessons] = useState<LibraryLesson[]>([])
  const [chats, setChats] = useState<ChatMatch[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [chatError, setChatError] = useState('')
  useEffect(() => {
    let active = true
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
  }, [])
  useEffect(() => {
    setChats([])
    setChatError('')
    const needed = category === 'all' || category === 'chat'
    setLoading(needed)
    if (!needed) return
    let active = true
    const timer = setTimeout(() => {
      api<ChatMatch[]>('search/chats?q=' + encodeURIComponent(filter))
        .then((rows) => {
          if (active) setChats(rows)
        })
        .catch((e) => {
          if (active) setChatError(String(e))
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    }, 120)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [category, filter])
  const matches = (s: string) => s.toLowerCase().includes(filter.trim().toLowerCase())
  const matchedRepos =
    category === 'all' || category === 'repo' ? repos.filter((r) => matches(repoLabel(r))) : []
  const matchedLessons =
    category === 'all' || category === 'course'
      ? lessons.filter((l) => matches(l.title + ' ' + l.theme))
      : []
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <DialogContent className="search-dialog" aria-describedby={undefined}>
        <DialogTitle className="sr-only">搜索学习记录</DialogTitle>
        <Input
          aria-label="搜索仓库"
          placeholder="搜索对话、仓库或课程"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <div className="search-results">
          {matchedRepos.map((r) => (
            <Button variant="ghost" key={r.id} onClick={() => navigate(r)}>
              <FolderGit2 />
              {repoLabel(r)}
            </Button>
          ))}
          {chats.map((match) => {
            const r = repos.find((r) => r.id === match.repo)
            return (
              r && (
                <Button
                  variant="ghost"
                  key={JSON.stringify([r.id, match.topic, match.position])}
                  onClick={() =>
                    navigate(r, {
                      topic: match.topic ?? 'overview',
                      turn: { index: match.position, scope: match.topic ? 'course' : 'repo' },
                    })
                  }
                >
                  <MessageCircle />
                  <span>{match.question}</span>
                  <small>{r.name}</small>
                </Button>
              )
            )
          })}
          {matchedLessons.map((l) => {
            const r = repos.find((r) => r.id === l.repoId)
            return (
              r && (
                <Button
                  variant="ghost"
                  key={r.id + l.topic}
                  onClick={() => navigate(r, { topic: l.topic })}
                >
                  <BookOpen />
                  {l.title}
                  <small>{r.name}</small>
                </Button>
              )
            )
          })}
          {(error || chatError) && <p role="alert">{error || chatError}</p>}
          {!matchedRepos.length && !matchedLessons.length && !chats.length && !loading && (
            <p>没有匹配的学习记录。</p>
          )}
        </div>
        <Filters
          value={category}
          change={setCategory}
          label="搜索范围"
          items={[
            ['all', '全部'],
            ['chat', '对话'],
            ['repo', '仓库'],
            ['course', '课程'],
          ]}
        />
      </DialogContent>
    </Dialog>
  )
}
