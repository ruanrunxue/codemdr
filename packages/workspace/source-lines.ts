// Git line numbers count a final unterminated line, but no extra line after the last LF.
export function sourceLines(text: string): string[] {
  if (!text) return []
  const lines = text.split(/\r?\n/)
  if (text.endsWith('\n')) lines.pop()
  return lines
}
