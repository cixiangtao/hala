import { EventEmitter } from 'node:events'
import { journal } from './feed.ts'
import type { Context } from 'cordis'
import { DatabaseSync } from 'node:sqlite'
import { SessionBusy, type AgentEvent, type Profile, type Run, type SessionStore } from '../contracts.ts'

export const sqliteSessions = {
  name: 'sqlite-sessions',
  provide: ['sessions'],
  apply(ctx: Context, path: string) {
    const db = new DatabaseSync(path)
    ctx.effect(() => () => db.close())
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 3000;
      CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS runs (
        id TEXT PRIMARY KEY, session TEXT NOT NULL REFERENCES sessions(id), profile TEXT NOT NULL,
        prompt TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'running', owner INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS one_active_run ON runs(session) WHERE status = 'running';
      CREATE INDEX IF NOT EXISTS session_runs ON runs(session);
      CREATE TABLE IF NOT EXISTS events (run TEXT NOT NULL REFERENCES runs(id), data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS run_events ON events(run);
    `)
    const feed = journal(db)
    const updates = new EventEmitter()
    updates.setMaxListeners(0)
    const owner = db.prepare('SELECT session FROM runs WHERE id=?')
    const eventInsert = db.prepare(
      "INSERT INTO events(run, data) SELECT id, ? FROM runs WHERE id = ? AND status = 'running'",
    )
    function append(id: string, event: AgentEvent) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const inserted = eventInsert.run(JSON.stringify(event), id)
        if (
          inserted.changes &&
          (event.kind === 'answer' || event.kind === 'error' || event.kind === 'cancelled')
        ) {
          db.prepare('UPDATE runs SET status = ? WHERE id = ?').run(event.kind, id)
        }
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
      updates.emit(String(owner.get(id)?.session))
    }
    // Recover runs left by an exited local process while respecting other live hosts.
    for (const row of db.prepare("SELECT id, owner FROM runs WHERE status = 'running'").all()) {
      try {
        process.kill(Number(row.owner), 0)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ESRCH')
          append(String(row.id), { kind: 'error', text: '服务退出，本次运行已中断。' })
      }
    }
    const store: SessionStore = {
      changes: (id, after) => feed.changes(id, after),
      subscribe(id, callback) {
        updates.on(id, callback)
        return () => {
          updates.off(id, callback)
        }
      },
      list() {
        return db
          .prepare(`
          SELECT s.id, (SELECT substr(prompt,1,80) FROM runs WHERE session=s.id ORDER BY rowid LIMIT 1) AS title,
            (SELECT count(*) FROM runs WHERE session=s.id) AS count,
            (SELECT status FROM runs WHERE session=s.id ORDER BY rowid DESC LIMIT 1) AS status
          FROM sessions s WHERE EXISTS (SELECT 1 FROM runs WHERE session=s.id)
          ORDER BY (SELECT max(seq) FROM change_log WHERE session=s.id) DESC
        `)
          .all()
          .map((row) => ({
            id: String(row.id),
            title: String(row.title),
            count: Number(row.count),
            status: row.status as Run['status'],
          }))
      },
      create() {
        const id = crypto.randomUUID()
        db.prepare('INSERT INTO sessions VALUES (?)').run(id)
        return id
      },
      get(id) {
        if (!db.prepare('SELECT 1 FROM sessions WHERE id = ?').get(id)) return
        db.exec('BEGIN')
        try {
          const rows = db
            .prepare('SELECT id, profile, prompt, status FROM runs WHERE session = ? ORDER BY rowid')
            .all(id)
          const events = db.prepare('SELECT data FROM events WHERE run = ? ORDER BY rowid')
          return {
            id,
            cursor: feed.cursor(id),
            runs: rows.map((row) => ({
              id: String(row.id),
              profile: row.profile as Profile,
              prompt: String(row.prompt),
              status: row.status as Run['status'],
              events: events.all(row.id).map((row) => JSON.parse(String(row.data)) as AgentEvent),
            })),
          }
        } finally {
          db.exec('END')
        }
      },
      begin(session, profile, prompt) {
        const id = crypto.randomUUID()
        const result = db
          .prepare(
            `
          INSERT INTO runs(id, session, profile, prompt, owner) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(session) WHERE status = 'running' DO NOTHING
        `,
          )
          .run(id, session, profile, prompt, process.pid)
        if (!result.changes) throw new SessionBusy('该会话已有运行中的任务')
        updates.emit(session)
        return id
      },
      append,
    }
    ctx.provide('sessions', store)
  },
}
