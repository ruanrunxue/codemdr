import React from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

// Teaching text is model output. Render Markdown through React and keep links
// local to an explicit user click, including any image links in a reply.
export function Prose({ text }: { text: string }) {
  return (
    <div className="prose">
      <Markdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
          img: ({ src, alt }) =>
            typeof src === 'string' ? (
              <a href={src} target="_blank" rel="noreferrer">
                {alt || '查看图片'}
              </a>
            ) : null,
          table: ({ children }) => (
            <div className="prose-table">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {text}
      </Markdown>
    </div>
  )
}
