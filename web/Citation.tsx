import React from 'react'
import { FileCode2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Location } from './Source.tsx'
import type { Ref } from '../packages/teaching/grounding.ts'
export function Citation({ refValue, open }: { refValue: Ref; open: (r: Location) => void }) {
  return (
    <Button size="xs" variant="secondary" className="citation" onClick={() => open(refValue)}>
      <FileCode2 />
      {refValue.path}:{refValue.line}
      {refValue.end && refValue.end !== refValue.line ? '–' + refValue.end : ''}
    </Button>
  )
}
