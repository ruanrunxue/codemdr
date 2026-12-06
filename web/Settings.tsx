import React from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

const themes = { system: '系统', light: '浅色', dark: '深色' } as const
export type Theme = keyof typeof themes
export function Settings({
  theme,
  change,
  root,
  model,
  configure,
  appearance,
}: {
  theme: Theme
  change: (t: Theme) => void
  root: string
  model?: string
  configure: () => void
  appearance: boolean
}) {
  return (
    <section className="settings-scroll">
      <div className="settings-inner">
        <h2>{appearance ? '外观' : '常规'}</h2>
        {appearance && (
          <div className="appearance-mode">
            <span>
              颜色模式<small>选择浅色、深色或跟随系统。</small>
            </span>
            <div className="theme-samples">
              {(Object.keys(themes) as Theme[]).map((t) => (
                <Button
                  variant="ghost"
                  title={themes[t]}
                  aria-label={themes[t]}
                  aria-pressed={theme === t}
                  key={t}
                  onClick={() => change(t)}
                >
                  <img alt="" src={'/appearance/' + t + '.webp'} />
                  <span className="sr-only">{themes[t]}</span>
                </Button>
              ))}
            </div>
          </div>
        )}
        <div className="settings-group">
          <div>
            <span>外观</span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" aria-label="选择外观">
                  {themes[theme]} <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="theme-options"
                align="end"
                alignOffset={-14}
                sideOffset={4}
              >
                <DropdownMenuRadioGroup value={theme} onValueChange={(v) => change(v as Theme)}>
                  {Object.entries(themes).map(([v, l]) => (
                    <DropdownMenuRadioItem value={v} key={v}>
                      {l}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <h2>源码教学</h2>
        <div className="settings-group">
          <div>
            <span>
              教学模型<small>Pi 使用此模型生成课程和回答问题。</small>
            </span>
            <Button variant="ghost" onClick={configure}>
              {model ?? '配置'} <ChevronDown />
            </Button>
          </div>
          <div>
            <span>
              默认工作区<small>导入时可以选择其他目录。</small>
            </span>
            <code>{root}</code>
          </div>
          <div>
            <span>仓库下载</span>
            <small>默认分支 · 深度 1</small>
          </div>
        </div>
      </div>
    </section>
  )
}
