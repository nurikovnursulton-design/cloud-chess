import express from 'express';
import http from 'http';
import { WebSocketServer } from 'ws';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { Chess } from 'chess.js';
import { db, init } from './db.js';
import { initSocial, socialRoutes } from './social.js';

const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.length < 16) throw new Error('JWT_SECRET (kamida 16 belgi) kerak');
const TIMES = { '1+0':[60,0], '3+0':[180,0], '5+0':[300,0], '10+0':[600,0], '15+10':[900,10] };
const USER = 'id,username,avatar,elo,wins,losses,draws';
const app = express();
app.use(express.json({ limit: '40kb' }));
app.use(express.static('public'));
for (const [url, dir] of [['chess','chess.js/dist/esm'], ['react','react/umd'], ['react-dom','react-dom/umd'], ['htm','htm/dist']])
  app.use('/vendor/' + url, express.static('node_modules/' + dir));

const wrap = f => (req, res) => f(req, res).catch(e => { console.error(e); res.status(500).json({ error: 'Server xatosi' }); });
const sign = id => jwt.sign({ id }, SECRET, { expiresIn: '7d' });
const uid = t => { try { return jwt.verify(t, SECRET).id; } catch { return null; } };
const hits = new Map(); setInterval(() => hits.clear(), 60000);
const limit = (req, res, next) => { const n = (hits.get(req.ip) || 0) + 1; hits.set(req.ip, n); n > 20 ? res.status(429).json({ error: 'Bir daqiqadan so‘ng urinib ko‘ring' }) : next(); };
const auth = (req, res, next) => { req.uid = uid(req.headers.authorization?.slice(7)); req.uid ? next() : res.status(401).json({ error: 'Qayta kiring' }); };

app.post('/api/register', limit, wrap(async (req, res) => {
  const { username, password } = req.body;
  if (!/^\w{3,20}$/.test(username || '') || typeof password !== 'string' || password.length < 8)
    return res.status(400).json({ error: 'Nom: 3-20 belgi (harf, raqam, _). Parol: kamida 8 belgi' });
  const r = await db.query('INSERT INTO users(username,hash) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING id', [username, await bcrypt.hash(password, 12)]);
  r.rows[0] ? res.json({ token: sign(r.rows[0].id) }) : res.status(409).json({ error: 'Bu nom band' });
}));
app.post('/api/login', limit, wrap(async (req, res) => {
  const u = (await db.query('SELECT id,hash FROM users WHERE username=$1', [String(req.body.username)])).rows[0];
  if (!u || !await bcrypt.compare(String(req.body.password), u.hash)) return res.status(401).json({ error: 'Nom yoki parol noto‘g‘ri' });
  res.json({ token: sign(u.id) });
}));
app.get('/api/me', auth, wrap(async (req, res) => {
  const user = (await db.query(`SELECT ${USER} FROM users WHERE id=$1`, [req.uid])).rows[0];
  const games = (await db.query(`SELECT g.id,g.result,g.reason,g.pgn,g.created,w.username white,b.username black FROM games g
    JOIN users w ON w.id=g.white JOIN users b ON b.id=g.black WHERE g.white=$1 OR g.black=$1 ORDER BY g.id DESC LIMIT 30`, [req.uid])).rows;
  res.json({ user, games });
}));
app.post('/api/avatar', auth, wrap(async (req, res) => {
  const a = String(req.body.avatar);
  if (!/^[♔♕♖♗♘♚♛♞]$/.test(a) && !(a.length < 30000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(a))) return res.sendStatus(400);
  await db.query('UPDATE users SET avatar=$1 WHERE id=$2', [req.body.avatar, req.uid]); res.json({});
}));
app.get('/api/leaderboard', wrap(async (req, res) => res.json((await db.query(`SELECT ${USER} FROM users ORDER BY elo DESC LIMIT 50`)).rows)));

socialRoutes(app, auth, wrap, id => sock(id).length > 0);

// Real vaqtli o'yinlar. Server yurishlar va soatni tekshiradi.
const games = new Map(), rooms = new Map(), queue = new Map();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, maxPayload: 2048 });
const send = (ws, m) => ws?.readyState === 1 && ws.send(JSON.stringify(m));
const sock = id => [...wss.clients].filter(c => c.uid === id);
const toPlayers = (g, m) => g.players.forEach(p => sock(p.id).forEach(c => send(c, m)));
const gameOf = id => [...games.values()].find(g => g.players.some(p => p.id === id));
const clocks = g => g.clock.map((c, i) => Math.max(0, c - (i === (g.chess.turn() === 'w' ? 0 : 1) ? Date.now() - g.last : 0)));
const state = g => ({ type: 'state', id: g.id, players: g.players, pgn: g.chess.pgn(), clock: clocks(g), chat: g.chat });

function start(a, b, time) {
  const players = Math.random() < .5 ? [a, b] : [b, a];
  const [sec, inc] = TIMES[time];
  const g = { id: crypto.randomUUID(), players, chess: new Chess(), clock: [sec * 1000, sec * 1000], inc: inc * 1000, last: Date.now(), chat: [] };
  g.chess.header('White', players[0].username, 'Black', players[1].username, 'TimeControl', time);
  games.set(g.id, g); toPlayers(g, state(g));
}
async function finish(g, result, reason) {
  if (!games.delete(g.id)) return;
  g.clock = clocks(g); g.chess.header('Result', result);
  toPlayers(g, { ...state(g), clock: g.clock, result, reason });
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    const [w, b] = g.players;
    const rows = (await c.query('SELECT id,elo FROM users WHERE id IN($1,$2) ORDER BY id FOR UPDATE', [w.id, b.id])).rows;
    const elo = Object.fromEntries(rows.map(r => [r.id, r.elo]));
    const sw = result === '1-0' ? 1 : result === '0-1' ? 0 : .5;
    const delta = Math.round(32 * (sw - 1 / (1 + 10 ** ((elo[b.id] - elo[w.id]) / 400))));
    for (const [p, s, d] of [[w, sw, delta], [b, 1 - sw, -delta]]) {
      const col = s === 1 ? 'wins' : s === 0 ? 'losses' : 'draws';
      await c.query(`UPDATE users SET elo=elo+$1, ${col}=${col}+1 WHERE id=$2`, [d, p.id]);
    }
    await c.query('INSERT INTO games(white,black,result,reason,pgn) VALUES($1,$2,$3,$4,$5)', [w.id, b.id, result, reason, g.chess.pgn()]);
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); console.error(e); } finally { c.release(); }
}
setInterval(() => games.forEach(g => {
  const i = clocks(g).indexOf(0);
  if (i >= 0) finish(g, i ? '1-0' : '0-1', 'Vaqt tugadi');
}), 200);

async function handle(ws, m) {
  if (m.type === 'auth') {
    const id = uid(m.token); if (!id) return ws.close();
    ws.user = (await db.query('SELECT id,username,avatar,elo FROM users WHERE id=$1', [id])).rows[0];
    if (!ws.user) return ws.close();
    ws.uid = id; const g = gameOf(id); if (g) send(ws, state(g)); return send(ws, { type: 'ready' });
  }
  if (!ws.uid) return;
  const g = gameOf(ws.uid);
  if (['find','create','join'].includes(m.type)) {
    if (g) return send(ws, state(g));
    queue.delete(ws.uid); for (const [k, r] of rooms) if (r.user.id === ws.uid) rooms.delete(k);
    if (m.type === 'join') {
      const code = String(m.code).toUpperCase(), r = rooms.get(code);
      if (!r) return send(ws, { type: 'error', error: 'Bunday xona topilmadi' });
      rooms.delete(code); return start(r.user, ws.user, r.time);
    }
    if (!Object.hasOwn(TIMES, m.time)) return;
    if (m.type === 'create') {
      const code = crypto.randomBytes(3).toString('hex').toUpperCase();
      rooms.set(code, { user: ws.user, time: m.time }); return send(ws, { type: 'room', code });
    }
    const other = [...queue].find(([, q]) => q.time === m.time);
    if (other) { queue.delete(other[0]); return start(other[1].user, ws.user, m.time); }
    queue.set(ws.uid, { user: ws.user, time: m.time }); return send(ws, { type: 'waiting' });
  }
  if (m.type === 'invite' && !g && Object.hasOwn(TIMES, m.time)) {
    const friend = (await db.query('SELECT id FROM users WHERE username=$1', [String(m.to)])).rows[0];
    if (!friend || !sock(friend.id).length) return send(ws, { type: 'error', error: 'Do‘stingiz Online bo‘limida emas' });
    for (const [k, r] of rooms) if (r.user.id === ws.uid) rooms.delete(k);
    const code = crypto.randomBytes(3).toString('hex').toUpperCase(); rooms.set(code, { user: ws.user, time: m.time });
    sock(friend.id).forEach(c => send(c, { type: 'invite', code, from: ws.user.username }));
    return send(ws, { type: 'room', code });
  }
  if (!g) return;
  const color = g.players[0].id === ws.uid ? 'w' : 'b';
  if (m.type === 'move' && g.chess.turn() === color) {
    const i = color === 'w' ? 0 : 1, left = clocks(g)[i];
    if (!left) return;
    try { g.chess.move({ from: m.from, to: m.to, promotion: m.promotion }); } catch { return send(ws, state(g)); }
    g.clock[i] = left + g.inc; g.last = Date.now();
    if (g.chess.isCheckmate()) return finish(g, color === 'w' ? '1-0' : '0-1', 'Mot');
    if (g.chess.isDraw()) return finish(g, '1/2-1/2', 'Durang');
    toPlayers(g, state(g));
  }
  if (m.type === 'resign') finish(g, color === 'w' ? '0-1' : '1-0', 'Taslim bo‘ldi');
  if (m.type === 'chat' && typeof m.text === 'string' && m.text.trim()) {
    g.chat = [...g.chat.slice(-49), { from: ws.user.username, text: m.text.slice(0, 200) }]; toPlayers(g, state(g));
  }
}
wss.on('connection', ws => {
  ws.on('message', d => { let m; try { m = JSON.parse(d); } catch { return; } if (m) handle(ws, m).catch(console.error); });
  ws.on('error', console.error);
  ws.on('close', () => { if (ws.uid && !sock(ws.uid).length) { queue.delete(ws.uid); for (const [k, r] of rooms) if (r.user.id === ws.uid) rooms.delete(k); } });
});
await init();
await initSocial();
server.listen(process.env.PORT || 3000, () => console.log('Cloud Chess: http://localhost:' + (process.env.PORT || 3000)));
