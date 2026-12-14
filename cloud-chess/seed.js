import bcrypt from 'bcryptjs';
import { db, init } from './db.js';
await init();
const hash = await bcrypt.hash('demo12345', 12);
for (const [u, a, elo] of [['ali','♛',1350], ['vali','♜',1280], ['malika','♝',1420]])
  await db.query('INSERT INTO users(username,hash,avatar,elo) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING', [u, hash, a, elo]);
console.log('Demo: ali / vali / malika, parol: demo12345'); await db.end();
