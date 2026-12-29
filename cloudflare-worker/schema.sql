-- Tables used by worker.ts (Cloudflare D1, database "pocketplay-rank-db").
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  secret_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'UN',
  overall_score INTEGER NOT NULL DEFAULT 0,
  overall_wins INTEGER NOT NULL DEFAULT 0,
  overall_bucket INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS scores (
  player_id TEXT NOT NULL,
  game_idx INTEGER NOT NULL,
  best_score INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  plays INTEGER NOT NULL DEFAULT 0,
  bucket INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, game_idx)
);
CREATE INDEX IF NOT EXISTS idx_scores_rank ON scores (game_idx, best_score DESC, wins DESC, updated_at ASC);
CREATE INDEX IF NOT EXISTS idx_players_rank ON players (overall_score DESC, overall_wins DESC, updated_at ASC);
CREATE TABLE IF NOT EXISTS snapshot_meta (
  key TEXT PRIMARY KEY,
  etag TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  payload_b64 TEXT NOT NULL
);
