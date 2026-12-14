import pg from 'pg';
export const db = new pg.Pool({ connectionString: process.env.DATABASE_URL || 'postgres://chess:chess@localhost:5432/chess' });
export async function init() {
  await db.query(`
  CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY, username TEXT UNIQUE NOT NULL, hash TEXT NOT NULL,
    avatar TEXT DEFAULT '♞', elo INT DEFAULT 1200, wins INT DEFAULT 0, losses INT DEFAULT 0, draws INT DEFAULT 0);
  CREATE TABLE IF NOT EXISTS games(id SERIAL PRIMARY KEY, white INT REFERENCES users(id), black INT REFERENCES users(id),
    result TEXT, reason TEXT, pgn TEXT, created TIMESTAMPTZ DEFAULT now());`);
}
