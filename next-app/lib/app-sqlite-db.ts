import Database from 'better-sqlite3'
import path from 'node:path'
import { getSqlitePath } from '@/lib/config'

let appDbSingleton: Database | null = null
let initialized = false

function resolveDbPath() {
  return path.resolve(process.cwd(), getSqlitePath())
}

export function appDb(): Database {
  if (appDbSingleton) return appDbSingleton
  appDbSingleton = new Database(resolveDbPath())
  appDbSingleton.pragma('foreign_keys = ON')
  return appDbSingleton
}

export function initAppTables(): void {
  if (initialized) return
  const db = appDb()
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_users (
      user_id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES app_users(user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_app_sessions_user ON app_sessions(user_id);

    CREATE TABLE IF NOT EXISTS app_follows (
      user_id INTEGER NOT NULL,
      entity_type TEXT NOT NULL,
      entity_key TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, entity_type, entity_key),
      FOREIGN KEY (user_id) REFERENCES app_users(user_id)
    );

    CREATE TABLE IF NOT EXISTS user_notifications (
      notification_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      entity_type TEXT NOT NULL,
      entity_key TEXT NOT NULL,
      biennium TEXT,
      bill_number INTEGER,
      event_summary TEXT NOT NULL,
      action_date TEXT,
      created_at TEXT NOT NULL,
      read_at TEXT,
      sent_at TEXT,
      UNIQUE (user_id, entity_type, entity_key, event_summary, action_date),
      FOREIGN KEY (user_id) REFERENCES app_users(user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_user_notifications_user
      ON user_notifications(user_id, created_at DESC);
  `)
  initialized = true
}
