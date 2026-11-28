import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import type { TaskRun } from "@vo/shared";

interface SqliteStatement {
  run: (...params: unknown[]) => { changes?: number };
  all: (...params: unknown[]) => Array<Record<string, unknown>>;
}

interface SqliteDatabase {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
  close: () => void;
}

const require = createRequire(import.meta.url);

/**
 * Local SQLite persistence (.vo-data/office.db) using Node 22.5+/24 built-in `node:sqlite`
 * (zero external npm dependencies), with automatic JSON fallback if running on older Node.
 */
export class TaskDatabase {
  private db: SqliteDatabase | null = null;
  private readonly jsonFallbackPath: string;
  public readonly mode: "sqlite" | "json";

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.jsonFallbackPath = path.join(dataDir, "tasks.json");
    const dbPath = path.join(dataDir, "office.db");

    try {
      const sqliteMod = require("node:sqlite") as {
        DatabaseSync: new (filename: string) => SqliteDatabase;
      };
      const db = new sqliteMod.DatabaseSync(dbPath);
      db.exec(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS tasks (
          task_id TEXT PRIMARY KEY,
          group_id TEXT,
          group_title TEXT,
          role_id TEXT NOT NULL,
          status TEXT NOT NULL,
          started_at TEXT NOT NULL,
          finished_at TEXT,
          conversation_id TEXT,
          payload_json TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_tasks_started_at ON tasks(started_at);
      `);
      this.db = db;
      this.mode = "sqlite";
    } catch {
      this.db = null;
      this.mode = "json";
    }
  }

  public loadRecentTasks(limit = 60): TaskRun[] {
    let rawTasks: TaskRun[] = [];
    if (this.db) {
      try {
        const rows = this.db
          .prepare("SELECT payload_json FROM tasks ORDER BY started_at DESC LIMIT ?")
          .all(limit);
        for (const row of rows.reverse()) {
          if (typeof row.payload_json === "string") {
            try {
              rawTasks.push(JSON.parse(row.payload_json) as TaskRun);
            } catch {
              // Skip corrupted row
            }
          }
        }
      } catch {
        rawTasks = [];
      }
    } else if (fs.existsSync(this.jsonFallbackPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.jsonFallbackPath, "utf-8")) as TaskRun[];
        if (Array.isArray(parsed)) rawTasks = parsed.slice(-limit);
      } catch {
        rawTasks = [];
      }
    }

    // Any task still marked "running" from a prior server shutdown should not stay stuck forever
    for (const task of rawTasks) {
      if (task.status === "running") {
        task.status = "cancelled";
        task.finishedAt = task.finishedAt ?? new Date().toISOString();
        task.errorMessage = task.errorMessage || "Terhenti saat server restart (klik ▶ Lanjutkan atau ↻ Ulangi)";
        this.upsertTask(task);
      }
    }
    return rawTasks;
  }

  public upsertTask(task: TaskRun): void {
    const serialized = JSON.stringify(task);
    if (this.db) {
      try {
        this.db
          .prepare(
            `INSERT INTO tasks (task_id, group_id, group_title, role_id, status, started_at, finished_at, conversation_id, payload_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(task_id) DO UPDATE SET
               group_id = excluded.group_id,
               group_title = excluded.group_title,
               role_id = excluded.role_id,
               status = excluded.status,
               started_at = excluded.started_at,
               finished_at = excluded.finished_at,
               conversation_id = excluded.conversation_id,
               payload_json = excluded.payload_json`
          )
          .run(
            task.taskId,
            task.groupId ?? null,
            task.groupTitle ?? null,
            task.roleId,
            task.status,
            task.startedAt,
            task.finishedAt ?? null,
            task.conversationId ?? null,
            serialized
          );
      } catch {
        // Non-fatal persistence error
      }
      return;
    }

    // JSON fallback
    try {
      const current = this.loadRecentTasks(100);
      const idx = current.findIndex((t) => t.taskId === task.taskId);
      if (idx === -1) current.push(task);
      else current[idx] = task;
      fs.writeFileSync(this.jsonFallbackPath, JSON.stringify(current.slice(-80), null, 2) + "\n", "utf-8");
    } catch {
      // Non-fatal
    }
  }

  public deleteFinishedTasks(): number {
    if (this.db) {
      try {
        const res = this.db
          .prepare("DELETE FROM tasks WHERE status IN ('completed', 'failed', 'cancelled')")
          .run();
        return Number(res.changes ?? 0);
      } catch {
        return 0;
      }
    }

    try {
      const current = this.loadRecentTasks(100);
      const kept = current.filter((t) => t.status === "running" || t.status === "queued" || t.status === "waiting_input");
      fs.writeFileSync(this.jsonFallbackPath, JSON.stringify(kept, null, 2) + "\n", "utf-8");
      return current.length - kept.length;
    } catch {
      return 0;
    }
  }

  public close(): void {
    if (this.db) {
      try {
        this.db.close();
      } catch {
        // Ignore close errors
      }
      this.db = null;
    }
  }
}
