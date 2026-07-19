import fs from "node:fs/promises";
import path from "node:path";
import Database from "better-sqlite3";

const dataDir = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
const dbPath = path.join(dataDir, "jepretyuk.sqlite");

await fs.mkdir(dataDir, { recursive: true });

const db = new Database(dbPath);
db.exec(`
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

const expired = db.prepare("SELECT id, object_path FROM shares WHERE expires_at <= ?").all(Date.now());
const deleteRow = db.prepare("DELETE FROM shares WHERE id = ?");

for (const record of expired) {
  await fs.rm(record.object_path, { force: true });
  deleteRow.run(record.id);
}

console.log(`cleanup-shares removed ${expired.length} expired share(s)`);
db.close();
