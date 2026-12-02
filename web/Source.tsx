import React, { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from './api.ts'
import type { Repository } from '../packages/workspace/index.ts'
export type Location = { path: string; line: number }
export function Source({
  repo,
  location,
  open,
}: {
  repo: Repository
  location: Location | null
  open: (l: Location) => void
}) {
  const [paths, setPaths] = useState<string[]>([]),
    [text, setText] = useState(''),
    [error, setError] = useState(''),
    [line, setLine] = useState('1')
  const path = location?.path
  useEffect(() => {
    let active = true
    api<string[]>('repos/' + repo.id + '/files')
      .then((v) => active && setPaths(v))
      .catch((e) => active && setError(String(e)))
    return () => {
      active = false
    }
  }, [repo.id])
  useEffect(() => {
    let active = true
    setText('')
    setError('')
    if (path)
      api<{ text: string }>('repos/' + repo.id + '/source?path=' + encodeURIComponent(path))
        .then((v) => active && setText(v.text))
        .catch((e) => active && setError(String(e)))
    return () => {
      active = false
    }
  }, [repo.id, path])
  useEffect(() => {
    setLine(String(location?.line ?? 1))
  }, [location])
  useEffect(() => {
    document.querySelector('[aria-current="location"]')?.scrollIntoView({ block: 'nearest' })
  }, [location, text])
  return (
    <section>
      <p className="revision">
        当前提交 <code>{repo.sha}</code>
      </p>
      <div className="reader">
        <div className="file-list">
          <h3>仓库文件</h3>
          {paths.map((p) => (
            <Button
              size="sm"
              variant="ghost"
              className="w-full justify-start overflow-hidden"
              key={p}
              onClick={() => open({ path: p, line: 1 })}
            >
              {p}
            </Button>
          ))}
        </div>
        <div className="code-pane">
          {path ? (
            <>
              <header>
                <strong>{path}</strong>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    open({ path, line: Number(line) })
                  }}
                >
                  <Input
                    className="w-18"
                    disabled={!text}
                    aria-label="跳转到行"
                    type="number"
                    min="1"
                    max={text.split('\n').length}
                    value={line}
                    onChange={(e) => setLine(e.target.value)}
                  />
                  <Button variant="outline" size="sm" disabled={!text}>
                    跳转
                  </Button>
                </form>
              </header>
              <pre>
                {text.split('\n').map((l, i) => (
                  <div key={i} aria-current={i + 1 === location?.line ? 'location' : undefined}>
                    <span>{i + 1}</span>
                    {l}
                  </div>
                ))}
              </pre>
            </>
          ) : (
            <p>选择一个文件阅读源码。</p>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      </div>
    </section>
  )
}
