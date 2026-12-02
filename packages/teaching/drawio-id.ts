// The same course ID must select the same draw.io cell after a restart.
export function drawioCellId(id: string) {
  return 'lesson_' + id.replace(/[^a-zA-Z0-9]/gu, (c) => '_' + c.codePointAt(0)!.toString(16) + '_')
}
