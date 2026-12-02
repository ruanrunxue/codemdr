import React, { useEffect, useState } from 'react'
import { api } from './api.ts'
export function Overview({ id, modelVersion }: { id: string; modelVersion: number }) {
  const [text, setText] = useState(''),
    [error, setError] = useState('')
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
  }, [id, modelVersion])
  return (
    <section className="my-5">
      <h2>项目概览</h2>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <p className="whitespace-pre-wrap">{text || 'Pi 正在阅读当前版本…'}</p>
      )}
    </section>
  )
}
