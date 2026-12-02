import React, { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { api } from './api.ts'
import type { IndexState } from '../packages/workspace/indexing.ts'
export function IndexStatus({ id, changed }: { id: string; changed: (s: IndexState) => void }) {
  const [state, setState] = useState<IndexState>(),
    [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    let timer: ReturnType<typeof setTimeout>
    async function poll() {
      try {
        const s = await api<IndexState>('repos/' + id + '/index')
        if (!active) return
        setState(s)
        changed(s)
        if (s.status === 'building') timer = setTimeout(poll, 650)
      } catch (e) {
        if (active) setState({ status: 'error', message: String(e) })
      }
    }
    void poll()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [id, attempt, changed])
  return (
    <div className="my-3 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
      <span role="status">
        {state?.message ?? '正在读取索引状态'}{' '}
        {state?.status === 'ready' &&
          '· 已解析 ' +
            state.indexed +
            ' / ' +
            state.total +
            ' 个文件 · ' +
            state.languages?.join(', ')}
      </span>
      <Button
        variant="ghost"
        size="sm"
        disabled={state?.status === 'building'}
        onClick={async () => {
          try {
            setState(await api('repos/' + id + '/index', {}))
            setAttempt((n) => n + 1)
          } catch (e) {
            setState({ status: 'error', message: String(e) })
          }
        }}
      >
        重建索引
      </Button>
    </div>
  )
}
