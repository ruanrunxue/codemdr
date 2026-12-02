import React, { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Prose } from './Prose.tsx'
import { api } from './api.ts'
export function Overview({
  id,
  modelVersion,
  configure,
}: {
  id: string
  modelVersion: number
  configure: () => void
}) {
  const [text, setText] = useState(''),
    [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setText('')
    setError('')
    api<{ text: string }>('repos/' + id + '/overview', {})
      .then((v) => active && setText(v.text))
      .catch((e) => active && setError(String(e)))
    return () => {
      active = false
    }
  }, [id, modelVersion, attempt])
  return (
    <section className="my-5">
      <h2>项目概览</h2>
      {error ? (
        <p role="alert">
          {error}{' '}
          {error.includes('教学模型') ? (
            <Button size="sm" variant="outline" onClick={configure}>
              选择教学模型
            </Button>
          ) : (
            <Button size="sm" variant="link" onClick={() => setAttempt((n) => n + 1)}>
              重试概览
            </Button>
          )}
        </p>
      ) : text ? (
        <Prose text={text} />
      ) : (
        <p role="status">Pi 正在阅读当前版本…</p>
      )}
    </section>
  )
}
