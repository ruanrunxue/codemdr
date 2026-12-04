import React, { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { api } from './api.ts'
import { Prose } from './Prose.tsx'
import type { SourceBook as Book } from '../server/books.ts'

export default function SourceBook({
  id,
  modelVersion,
  configure,
}: {
  id: string
  modelVersion: number
  configure: () => void
}) {
  const [book, setBook] = useState<Book>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setError('')
    api<Book>('repos/' + id + '/book', {})
      .then((value) => {
        if (active) setBook(value)
      })
      .catch((err: Error) => {
        if (active) setError(err.message)
      })
    return () => {
      active = false
    }
  }, [id, modelVersion, attempt])

  return (
    <article aria-label="源码书" className="source-book" id="source-book" tabIndex={-1}>
      {book ? (
        <>
          <header>
            <h1>{book.outline.title}</h1>
            <p>
              源码版本 <code title={book.sha}>{book.sha.slice(0, 12)}</code>
            </p>
          </header>
          <div className="book-layout">
            <nav aria-label="全书目录">
              <h2>全书目录</h2>
              <ol>
                {book.outline.parts.map((part, partIndex) => (
                  <li key={partIndex}>
                    <strong>{part.title}</strong>
                    <ol>
                      {part.chapters.map((chapter, chapterIndex) => (
                        <li key={chapterIndex}>
                          {chapter.title}
                          <ol>
                            {chapter.sections.map((section, sectionIndex) => (
                              <li key={sectionIndex}>
                                {partIndex === 0 ? (
                                  <a href={'#overview-' + chapterIndex + '-' + sectionIndex}>
                                    {section}
                                  </a>
                                ) : (
                                  section
                                )}
                              </li>
                            ))}
                          </ol>
                        </li>
                      ))}
                    </ol>
                  </li>
                ))}
              </ol>
            </nav>
            <section aria-label="总览正文">
              <h2>{book.outline.parts[0].title}</h2>
              {book.outline.parts[0].chapters.map((chapter, chapterIndex) => (
                <section key={chapterIndex}>
                  <h3>{chapter.title}</h3>
                  {chapter.sections.map((title, sectionIndex) => (
                    <section
                      key={sectionIndex}
                      id={'overview-' + chapterIndex + '-' + sectionIndex}
                    >
                      <h4>{title}</h4>
                      <Prose text={book.overview[chapterIndex][sectionIndex]} />
                    </section>
                  ))}
                </section>
              ))}
            </section>
          </div>
        </>
      ) : error ? (
        <p role="alert">
          {error}{' '}
          {error.includes('教学模型') ? (
            <Button variant="link" onClick={configure}>
              选择教学模型
            </Button>
          ) : (
            <Button variant="link" onClick={() => setAttempt((n) => n + 1)}>
              重试生成
            </Button>
          )}
        </p>
      ) : (
        <p role="status">Pi 正在编写源码书目录和总览…</p>
      )}
    </article>
  )
}
