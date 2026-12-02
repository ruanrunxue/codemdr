import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Repository } from '../workspace/index.ts'

export function openRecords(home: string) {
  mkdirSync(home,{recursive:true,mode:0o700})
  const db = new DatabaseSync(join(home,'learning.sqlite'))
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS repositories(id TEXT PRIMARY KEY, path TEXT UNIQUE, data TEXT NOT NULL)')
  return {
    save(repo: Repository) { db.prepare('INSERT INTO repositories VALUES (?, ?, ?)').run(repo.id,repo.path,JSON.stringify(repo)) },
    all(): Repository[] { return db.prepare('SELECT data FROM repositories ORDER BY rowid DESC').all().map(row => JSON.parse(String(row.data))) },
    get(id:string):Repository {
      const row = db.prepare('SELECT data FROM repositories WHERE id=?').get(id)
      if (!row) throw Error('仓库不存在')
      return JSON.parse(String(row.data))
    },
    close:()=>db.close(),
  }
}
export type Records = ReturnType<typeof openRecords>
