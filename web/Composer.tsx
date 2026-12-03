import React, { useRef } from 'react'
import { ArrowUp, LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupTextarea } from '@/components/ui/input-group'

export function Composer({
  label,
  placeholder,
  value,
  change,
  submit,
  action,
  busy = false,
  children,
  trailing,
  expanded = false,
}: {
  label: string
  placeholder: string
  value: string
  change: (value: string) => void
  submit: () => void
  action: string
  busy?: boolean
  expanded?: boolean
  trailing?: React.ReactNode
  children?: React.ReactNode
}) {
  const composing = useRef(false)
  const disabled = busy || !value.trim()
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!disabled) submit()
      }}
    >
      <InputGroup className="composer" data-expanded={expanded || value.length > 0}>
        <InputGroupTextarea
          aria-label={label}
          placeholder={placeholder}
          rows={1}
          value={value}
          onChange={(e) => change(e.target.value)}
          onCompositionStart={() => {
            composing.current = true
          }}
          onCompositionEnd={() => {
            composing.current = false
          }}
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              !e.shiftKey &&
              !composing.current &&
              !e.nativeEvent.isComposing &&
              e.nativeEvent.keyCode !== 229
            ) {
              e.preventDefault()
              if (!disabled) e.currentTarget.form?.requestSubmit()
            }
          }}
        />
        <InputGroupAddon align="block-end" className="composer-tools">
          <div className="composer-leading">{children}</div>
          <div className="composer-trailing">{trailing}</div>
          <Button
            className="send"
            size="icon"
            type="submit"
            disabled={disabled}
            aria-label={action}
            title={action}
          >
            {busy ? <LoaderCircle className="animate-spin" /> : <ArrowUp />}
          </Button>
        </InputGroupAddon>
      </InputGroup>
    </form>
  )
}
