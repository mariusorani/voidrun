import Database, { type Database as DatabaseType } from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, "..", "voidrun.db");

const db: DatabaseType = new Database(DB_PATH);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    score INTEGER NOT NULL,
    wave INTEGER NOT NULL,
    max_multiplier REAL NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`);

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_scores_desc ON scores (score DESC)
`);

// Seed with fake high scores if table is empty
const count = db.prepare("SELECT COUNT(*) as cnt FROM scores").get() as {
  cnt: number;
};

if (count.cnt === 0) {
  const seeds = [
    { name: "ACE", score: 50000, wave: 25, multiplier: 4.2 },
    { name: "PRO", score: 42000, wave: 22, multiplier: 3.8 },
    { name: "ZAP", score: 35000, wave: 20, multiplier: 3.5 },
    { name: "NEO", score: 28000, wave: 18, multiplier: 3.1 },
    { name: "MAX", score: 22000, wave: 15, multiplier: 2.8 },
    { name: "REX", score: 18000, wave: 13, multiplier: 2.5 },
    { name: "JET", score: 14000, wave: 11, multiplier: 2.2 },
    { name: "SKY", score: 10000, wave: 9, multiplier: 1.9 },
    { name: "RAY", score: 7000, wave: 7, multiplier: 1.5 },
    { name: "DOT", score: 5000, wave: 5, multiplier: 1.2 },
  ];

  const insert = db.prepare(
    "INSERT INTO scores (name, score, wave, max_multiplier) VALUES (?, ?, ?, ?)"
  );

  const seedAll = db.transaction(() => {
    for (const s of seeds) {
      insert.run(s.name, s.score, s.wave, s.multiplier);
    }
  });

  seedAll();
}

export function getTopScores(limit = 20) {
  return db
    .prepare(
      `SELECT name, score, wave, max_multiplier as multiplier, created_at as date
       FROM scores ORDER BY score DESC LIMIT ?`
    )
    .all(limit) as Array<{
    name: string;
    score: number;
    wave: number;
    multiplier: number;
    date: string;
  }>;
}

export function insertScore(
  name: string,
  score: number,
  wave: number,
  maxMultiplier: number
): number {
  db.prepare(
    "INSERT INTO scores (name, score, wave, max_multiplier) VALUES (?, ?, ?, ?)"
  ).run(name, score, wave, maxMultiplier);

  const rank = db
    .prepare("SELECT COUNT(*) as rank FROM scores WHERE score > ?")
    .get(score) as { rank: number };

  return rank.rank + 1;
}

export default db;
