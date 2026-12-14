import { db } from './db.js';
export async function initSocial() {
  await db.query(`CREATE TABLE IF NOT EXISTS friends(user_id INT REFERENCES users(id), friend_id INT REFERENCES users(id), PRIMARY KEY(user_id,friend_id));`);
  await db.query(`CREATE TABLE IF NOT EXISTS tournaments(id SERIAL PRIMARY KEY, name TEXT NOT NULL, starts TIMESTAMPTZ NOT NULL, ends TIMESTAMPTZ NOT NULL);`);
  await db.query(`CREATE TABLE IF NOT EXISTS entries(tournament INT REFERENCES tournaments(id), user_id INT REFERENCES users(id), PRIMARY KEY(tournament,user_id));`);
}
export function socialRoutes(app, auth, wrap, online) {
  app.get('/api/friends', auth, wrap(async (req, res) => {
    const r = await db.query('SELECT u.id,u.username,u.elo,u.avatar FROM friends f JOIN users u ON u.id=f.friend_id WHERE f.user_id=$1', [req.uid]);
    res.json(r.rows.map(u => ({ ...u, online: online(u.id) })));
  }));
  app.post('/api/friends', auth, wrap(async (req, res) => {
    const u = (await db.query('SELECT id FROM users WHERE username=$1', [String(req.body.username)])).rows[0];
    if (!u || u.id === req.uid) return res.status(404).json({ error: 'Foydalanuvchi topilmadi' });
    await db.query('INSERT INTO friends VALUES($1,$2) ON CONFLICT DO NOTHING', [req.uid, u.id]); res.json({});
  }));
  app.get('/api/tournaments', auth, wrap(async (req, res) => {
    const list = (await db.query('SELECT * FROM tournaments ORDER BY id DESC LIMIT 10')).rows;
    for (const t of list) {
      const p = (await db.query('SELECT u.id,u.username FROM entries e JOIN users u ON u.id=e.user_id WHERE e.tournament=$1', [t.id])).rows;
      const pts = new Map(p.map(u => [u.id, 0]));
      const games = (await db.query('SELECT white,black,result FROM games WHERE created>=$1 AND created<=$2', [t.starts, t.ends])).rows;
      for (const g of games) {
        if (!pts.has(g.white) || !pts.has(g.black)) continue;
        const w = g.result === '1-0' ? 1 : g.result === '0-1' ? 0 : .5;
        pts.set(g.white, pts.get(g.white) + w); pts.set(g.black, pts.get(g.black) + 1 - w);
      }
      t.joined = pts.has(req.uid);
      t.table = p.map(u => ({ username: u.username, points: pts.get(u.id) })).sort((a, b) => b.points - a.points);
    }
    res.json(list);
  }));
  app.post('/api/tournaments', auth, wrap(async (req, res) => {
    const name = String(req.body.name || '').trim().slice(0, 40);
    if (!name) return res.status(400).json({ error: 'Turnir nomini yozing' });
    await db.query('INSERT INTO tournaments(name,starts,ends) VALUES($1,$2,$3)', [name, new Date(), new Date(Date.now() + 86400000)]); res.json({});
  }));
  app.post('/api/join', auth, wrap(async (req, res) => {
    const t = (await db.query('SELECT id FROM tournaments WHERE id=$1 AND ends>$2', [Number(req.body.id) || 0, new Date()])).rows[0];
    if (!t) return res.status(400).json({ error: 'Turnir tugagan' });
    await db.query('INSERT INTO entries VALUES($1,$2) ON CONFLICT DO NOTHING', [t.id, req.uid]); res.json({});
  }));
}
