import "server-only";

import fs from "node:fs";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { getServerConfig } from "./config";
import * as schema from "./schema";

type DatabaseState = {
  raw: Database.Database;
  db: ReturnType<typeof drizzle<typeof schema>>;
};

const globalForDb = globalThis as typeof globalThis & {
  __jepretyukDb?: DatabaseState;
};

const ensureSchema = (raw: Database.Database) => {
  raw.pragma("journal_mode = WAL");
  raw.exec(`
    CREATE TABLE IF NOT EXISTS shares (
      id TEXT PRIMARY KEY,
      object_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      delete_token_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
  `);
  raw.exec("CREATE INDEX IF NOT EXISTS shares_expires_at_idx ON shares (expires_at);");
};

export const getDatabase = () => {
  if (globalForDb.__jepretyukDb) {
    return globalForDb.__jepretyukDb;
  }

  const config = getServerConfig();
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.mkdirSync(config.sharesDir, { recursive: true });

  const raw = new Database(config.dbPath);
  ensureSchema(raw);
  const db = drizzle(raw, { schema });
  const state = { raw, db };
  globalForDb.__jepretyukDb = state;
  return state;
};
