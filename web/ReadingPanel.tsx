import React, { useEffect, useRef } from 'react'
import { FileCode2, Workflow, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { useIsMobile } from '@/hooks/use-mobile'

export type Panel = 'diagram' | 'source'
export function ReadingPanel({
  panel,
  switchTo,
  close,
  children,
}: {
  panel: Panel
  switchTo: (p: Panel) => void
  close: () => void
  children: React.ReactNode
}) {
  const mobile = useIsMobile()
  const region = useRef<HTMLElement>(null)
  useEffect(() => {
    region.current?.focus({ preventScroll: true })
  }, [mobile, panel])
  useEffect(() => {
    if (mobile) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [mobile, close])
  const content = (
    <>
      <header className="panel-bar">
        <Button
          variant={panel === 'source' ? 'secondary' : 'ghost'}
          size="sm"
          aria-pressed={panel === 'source'}
          onClick={() => switchTo('source')}
        >
          <FileCode2 />
          源码
        </Button>
        <Button
          variant={panel === 'diagram' ? 'secondary' : 'ghost'}
          size="sm"
          aria-pressed={panel === 'diagram'}
          onClick={() => switchTo('diagram')}
        >
          <Workflow />
          教学图
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto round"
          aria-label="关闭阅读面板"
          onClick={close}
        >
          <X />
        </Button>
      </header>
      <div className="panel-body">{children}</div>
    </>
  )
  if (mobile)
    return (
      <Sheet
        open
        onOpenChange={(v) => {
          if (!v) close()
        }}
      >
        <SheetContent
          side="right"
          className="mobile-reader"
          showCloseButton={false}
          aria-describedby={undefined}
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          <SheetTitle className="sr-only">阅读面板</SheetTitle>
          {content}
        </SheetContent>
      </Sheet>
    )
  return (
    <aside ref={region} tabIndex={-1} className="reading-panel" aria-label="阅读面板">
      {content}
    </aside>
  )
}
