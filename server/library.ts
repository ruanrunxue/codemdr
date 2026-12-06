import type { Records } from '../packages/learning-records/index.ts'
import type { Repository } from '../packages/workspace/index.ts'
import { startProgress, type Route } from './courses.ts'

// Reading the catalogue only inspects material already saved on this computer.
export function learningLibrary(records: Records) {
  return records.all().flatMap((repo: Repository) => {
    const route = records.read<Route | null>(repo.id, 'route', null)
    const progress = records.read(repo.id, 'progress', startProgress)
    const overview = {
      id: 'overview',
      title: '项目概览',
      theme: '项目概览',
      reason: '从整体了解仓库的用途和主要模块。',
    }
    const topics = route
      ? route.order.flatMap((id) => route.topics.filter((t) => t.id === id))
      : [overview]
    const keys = records.keys(repo.id)
    return topics.map((topic) => {
      const key = topic.id === 'overview' ? 'architecture' : 'flow:' + topic.id
      return {
        repoId: repo.id,
        topic: topic.id,
        title: topic.title,
        theme: topic.theme,
        reason: topic.reason,
        visited: progress.visited.includes(topic.id),
        drawn: keys.has(key),
      }
    })
  })
}
export type LibraryLesson = ReturnType<typeof learningLibrary>[number]
