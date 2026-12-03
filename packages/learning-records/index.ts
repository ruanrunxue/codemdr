import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Repository } from '../workspace/index.ts'

export function openRecords(home: string) {
  mkdirSync(home, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(join(home, 'learning.sqlite'))
  db.exec(
    'PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS repositories(id TEXT PRIMARY KEY, path TEXT UNIQUE, data TEXT NOT NULL)',
  )
  db.exec(
    'CREATE TABLE IF NOT EXISTS learning(repo TEXT NOT NULL, key TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(repo,key))',
  )
  const pending = new Map<string, Promise<unknown>>()
  function read<T>(repo: string, key: string, fallback: T): T {
    const row = db.prepare('SELECT data FROM learning WHERE repo=? AND key=?').get(repo, key)
    return row ? JSON.parse(String(row.data)) : fallback
  }
  function write(repo: string, key: string, data: unknown) {
    db.prepare(
      'INSERT INTO learning VALUES(?,?,?) ON CONFLICT(repo,key) DO UPDATE SET data=excluded.data',
    ).run(repo, key, JSON.stringify(data))
  }
  async function generate<T>(
    repo: string,
    key: string,
    make: () => Promise<T>,
    persist?: (value: T) => boolean,
  ): Promise<T> {
    const existing = read<T | null>(repo, key, null)
    if (existing !== null) return existing
    const id = JSON.stringify([repo, key])
    let work = pending.get(id)
    if (!work) {
      work = make()
        .then((v) => {
          if (!persist || persist(v)) write(repo, key, v)
          return v
        })
        .finally(() => pending.delete(id))
      pending.set(id, work)
    }
    return (await work) as T
  }
  return {
    read,
    write,
    generate,
    save(repo: Repository): Repository {
      const row = db.prepare('SELECT data FROM repositories WHERE path=?').get(repo.path)
      const previous: Repository | undefined = row && JSON.parse(String(row.data))
      const saved =
        previous?.sha === repo.sha && previous.url === repo.url
          ? { ...repo, id: previous.id }
          : repo
      db.prepare(
        'INSERT INTO repositories VALUES (?,?,?) ON CONFLICT(path) DO UPDATE SET id=excluded.id,data=excluded.data',
      ).run(saved.id, saved.path, JSON.stringify(saved))
      return saved
    },
    all(): Repository[] {
      return db
        .prepare('SELECT data FROM repositories ORDER BY rowid DESC')
        .all()
        .map((row) => JSON.parse(String(row.data)))
    },
    get(id: string): Repository {
      const row = db.prepare('SELECT data FROM repositories WHERE id=?').get(id)
      if (!row) throw Error('仓库不存在')
      return JSON.parse(String(row.data))
    },
    close: () => db.close(),
  }
}
export type Records = ReturnType<typeof openRecords>
