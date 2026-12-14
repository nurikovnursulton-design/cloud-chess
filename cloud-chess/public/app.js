import htm from '/vendor/htm/htm.module.js';
import { Chess } from '/vendor/chess/chess.js';
import { bestMove, analyze } from './ai.js';
import { Learn, Social } from './extra.js';
const { useState, useEffect, useRef } = React;
const html = htm.bind(React.createElement);
const G = { p:'♟', n:'♞', b:'♝', r:'♜', q:'♛', k:'♚' };
const api = async (path, body) => {
  const r = await fetch('/api/' + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + localStorage.token } });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'So‘rov bajarilmadi'); return d;
};
const load = pgn => { const g = new Chess(); if (pgn) g.loadPgn(pgn); return g; };
const fmt = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
const save = pgn => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([pgn])); a.download = 'cloud-chess.pgn'; a.click(); };
const Logo = () => html`<div class="logo"><svg viewBox="0 0 64 44" width="46"><path d="M16 40a14 14 0 0 1-1-28 19 19 0 0 1 35 3 13 13 0 0 1-2 25z" fill="var(--sky)"/><text x="32" y="36" text-anchor="middle" font-size="29" fill="var(--bg)">♞</text></svg><b>Cloud Chess</b></div>`;

const Av = ({ a }) => a.startsWith('data:') ? html`<img class="av" src=${a} alt=""/>` : a;
function Board({ game, flip, canMove, onMove }) {
  const [sel, setSel] = useState(null), [promo, setPromo] = useState(null);
  useEffect(() => { setSel(null); setPromo(null); }, [game.fen()]);
  const targets = sel ? game.moves({ square: sel, verbose: true }) : [];
  const last = game.history({ verbose: true }).at(-1);
  const ranks = flip ? [1,2,3,4,5,6,7,8] : [8,7,6,5,4,3,2,1], files = flip ? 'hgfedcba' : 'abcdefgh';
  const click = sq => {
    if (!canMove) return;
    const m = targets.find(t => t.to === sq);
    if (m) { m.promotion ? setPromo(m) : onMove({ from: m.from, to: m.to }); return setSel(null); }
    setSel(game.get(sq)?.color === game.turn() ? sq : null);
  };
  return html`<div class="wrap"><div class="board">${ranks.flatMap((r, y) => [...files].map((f, x) => {
    const sq = f + r, p = game.get(sq);
    const cls = [(x + y) % 2 ? 'dark' : 'light', sq === sel && 'sel', (sq === last?.from || sq === last?.to) && 'last',
      targets.some(t => t.to === sq) && 'hint', p?.type === 'k' && p.color === game.turn() && game.inCheck() && 'check'].filter(Boolean).join(' ');
    return html`<button key=${sq} class=${cls} aria-label=${sq} onClick=${() => click(sq)}>${p && html`<span class=${p.color}>${G[p.type]}︎</span>`}</button>`;
  }))}</div>${promo && html`<div class="promo">${['q','r','b','n'].map(t => html`<button onClick=${() => { onMove({ from: promo.from, to: promo.to, promotion: t }); setPromo(null); }}>${G[t]}︎</button>`)}</div>`}</div>`;
}
const Moves = ({ game }) => html`<div class="moves">${game.history().map((m, i) => html`<span key=${i}>${i % 2 ? '' : i / 2 + 1 + '. '}${m}</span>`)}</div>`;

function Computer() {
  const game = useRef(new Chess()).current;
  const [, redraw] = useState(0), [level, setLevel] = useState(2), [report, setReport] = useState(null);
  const tick = () => redraw(n => n + 1);
  useEffect(() => {
    if (game.turn() === 'b' && !game.isGameOver()) { const t = setTimeout(() => { game.move(bestMove(game, level)); tick(); }, 250); return () => clearTimeout(t); }
  }, [game.fen(), level]);
  const over = game.isCheckmate() ? (game.turn() === 'b' ? 'Mot. Siz yutdingiz!' : 'Mot. Kompyuter yutdi.') : game.isDraw() ? 'Durang' : null;
  return html`<div class="play"><${Board} game=${game} canMove=${game.turn() === 'w' && !over} onMove=${m => { game.move(m); setReport(null); tick(); }}/>
    <aside><h2>${over || (game.turn() === 'w' ? 'Sizning navbatingiz' : 'Kompyuter o‘ylayapti…')}</h2>
    <label>Daraja <select value=${level} onChange=${e => setLevel(+e.target.value)}>${[1,2,3,4,5].map(n => html`<option value=${n}>${n}</option>`)}</select></label>
    <div class="row"><button disabled=${game.turn() !== 'w' && !over} onClick=${() => { if (game.turn() === 'w') game.undo(); game.undo(); setReport(null); tick(); }}>Orqaga qaytarish</button>
    <button onClick=${() => { game.reset(); setReport(null); tick(); }}>Yangi o‘yin</button>
    <button onClick=${() => save(game.pgn())}>PGN saqlash</button>
    <button disabled=${!game.history().length} onClick=${() => { setReport(['Tahlil qilinmoqda…']); setTimeout(() => setReport(analyze(game.history())), 50); }}>Tahlil qilish</button></div>
    <${Moves} game=${game}/>${report && html`<ul>${report.map(x => html`<li>${x}</li>`)}</ul>`}</aside></div>`;
}

function Online({ user }) {
  const ws = useRef(), [s, setS] = useState(null), [note, setNote] = useState('Ulanmoqda…');
  const [time, setTime] = useState('5+0'), [code, setCode] = useState(''), [text, setText] = useState(''), [, setNow] = useState(0);
  const [friend, setFriend] = useState(''), [invite, setInvite] = useState(null);
  const send = m => ws.current?.readyState === 1 && ws.current.send(JSON.stringify(m));
  useEffect(() => {
    let dead = false, retry;
    const connect = () => {
      const w = ws.current = new WebSocket(location.origin.replace('http', 'ws'));
      w.onopen = () => send({ type: 'auth', token: localStorage.token });
      w.onmessage = e => { const m = JSON.parse(e.data);
        if (m.type === 'invite') setInvite(m);
        else if (m.type === 'state') { setS({ ...m, at: Date.now() }); setNote(''); }
        else setNote(m.type === 'room' ? `Xona kodi: ${m.code}. Do‘stingizga yuboring.` : m.type === 'waiting' ? 'Raqib qidirilmoqda…' : m.type === 'error' ? m.error : ''); };
      w.onclose = () => { if (!dead) { setNote('Aloqa uzildi, qayta ulanmoqda…'); retry = setTimeout(connect, 2000); } };
    };
    connect(); const t = setInterval(() => setNow(n => n + 1), 200);
    return () => { dead = true; clearTimeout(retry); clearInterval(t); ws.current.close(); };
  }, []);
  if (!s) return html`<div class="card"><h2>Online o‘yin</h2>
    <label>Vaqt <select value=${time} onChange=${e => setTime(e.target.value)}>${['1+0','3+0','5+0','10+0','15+10'].map(t => html`<option>${t}</option>`)}</select></label>
    <div class="row"><button class="primary" onClick=${() => send({ type: 'find', time })}>Tasodifiy raqib topish</button><button onClick=${() => send({ type: 'create', time })}>Xona yaratish</button></div>
    <div class="row"><input placeholder="Xona kodi" value=${code} onInput=${e => setCode(e.target.value)}/><button onClick=${() => send({ type: 'join', code })}>Qo‘shilish</button></div>
    <div class="row"><input placeholder="Do‘st nomi" value=${friend} onInput=${e => setFriend(e.target.value)}/><button onClick=${() => send({ type: 'invite', to: friend, time })}>Taklif qilish</button></div>
    ${invite && html`<button class="primary" onClick=${() => { send({ type: 'join', code: invite.code }); setInvite(null); }}>${invite.from} taklifini qabul qilish</button>`}
    <p role="status">${note}</p></div>`;
  const game = load(s.pgn), me = s.players[0].id === user.id ? 0 : 1, turn = game.turn() === 'w' ? 0 : 1;
  const player = i => html`<div class="player"><span><${Av} a=${s.players[i].avatar}/> ${s.players[i].username} (${s.players[i].elo})</span><b>${fmt(Math.max(0, s.clock[i] - (!s.result && i === turn ? Date.now() - s.at : 0)))}</b></div>`;
  return html`<div class="play"><div>${player(1 - me)}<${Board} game=${game} flip=${me === 1} canMove=${!s.result && turn === me} onMove=${m => send({ type: 'move', ...m })}/>${player(me)}</div>
    <aside><h2>${s.result ? `${s.result}: ${s.reason}` : turn === me ? 'Sizning navbatingiz' : 'Raqib navbati'}</h2><p>${note}</p>
    <div class="row">${s.result ? html`<button onClick=${() => { setS(null); setNote(''); }}>Yangi o‘yin</button><button onClick=${() => save(s.pgn)}>PGN saqlash</button>` : html`<button onClick=${() => send({ type: 'resign' })}>Taslim bo‘lish</button>`}</div>
    <${Moves} game=${game}/><div class="chat">${s.chat.map(c => html`<p><b>${c.from}:</b> ${c.text}</p>`)}</div>
    ${!s.result && html`<input placeholder="Xabar yozing va Enter bosing" maxLength="200" value=${text} onInput=${e => setText(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter') { send({ type: 'chat', text }); setText(''); } }}/>`}</aside></div>`;
}

function Profile({ logout }) {
  const [d, setD] = useState(null), [err, setErr] = useState('');
  const get = () => api('me').then(setD).catch(e => setErr(e.message));
  useEffect(() => { get(); }, []);
  if (!d) return html`<p>${err || 'Yuklanmoqda…'}</p>`;
  const u = d.user;
  return html`<div class="card"><h2><${Av} a=${u.avatar}/> ${u.username}</h2><p>Reyting: <b>${u.elo}</b>. G‘alaba: ${u.wins}, mag‘lubiyat: ${u.losses}, durang: ${u.draws}</p>
    <div class="row">${['♔','♕','♖','♗','♘','♚','♛','♞'].map(a => html`<button onClick=${() => api('avatar', { avatar: a }).then(get)}>${a}</button>`)}</div>
    <label>Profil rasmi <input type="file" accept="image/*" onChange=${async e => {
      try { const img = await createImageBitmap(e.target.files[0]), c = document.createElement('canvas'), n = Math.min(img.width, img.height);
        c.width = c.height = 96; c.getContext('2d').drawImage(img, (img.width - n) / 2, (img.height - n) / 2, n, n, 0, 0, 96, 96);
        await api('avatar', { avatar: c.toDataURL('image/jpeg', .8) }); get(); } catch { setErr('Rasm yuklanmadi'); } }}/></label><p role="alert">${err}</p>
    <h3>O‘yinlar tarixi</h3>${d.games.length ? d.games.map(g => html`<div class="player"><span>${g.white} va ${g.black}: ${g.result} (${g.reason})</span><button onClick=${() => save(g.pgn)}>PGN</button></div>`) : html`<p>Hali o‘yin yo‘q. Online bo‘limida birinchisini boshlang.</p>`}
    <button onClick=${logout}>Chiqish</button></div>`;
}
function Leaders() {
  const [l, setL] = useState([]); useEffect(() => { api('leaderboard').then(setL).catch(() => {}); }, []);
  return html`<div class="card"><h2>Reyting jadvali</h2>${l.map((u, i) => html`<div class="player"><span>${i + 1}. <${Av} a=${u.avatar}/> ${u.username}</span><b>${u.elo}</b></div>`)}</div>`;
}
function Auth({ done }) {
  const [u, setU] = useState(''), [p, setP] = useState(''), [err, setErr] = useState('');
  const go = path => api(path, { username: u, password: p }).then(d => { localStorage.token = d.token; done(); }).catch(e => setErr(e.message));
  return html`<div class="card"><h2>Hisobingizga kiring</h2><input placeholder="Foydalanuvchi nomi" value=${u} onInput=${e => setU(e.target.value)}/>
    <input type="password" placeholder="Parol (kamida 8 belgi)" value=${p} onInput=${e => setP(e.target.value)}/>
    <div class="row"><button class="primary" onClick=${() => go('login')}>Kirish</button><button onClick=${() => go('register')}>Ro‘yxatdan o‘tish</button></div><p role="alert">${err}</p></div>`;
}
function App() {
  const [tab, setTab] = useState('ai'), [user, setUser] = useState(null);
  const [pieces, setPieces] = useState(localStorage.pieces || 'classic');
  const [theme, setTheme] = useState(localStorage.theme || 'dark'), [skin, setSkin] = useState(localStorage.skin || 'sky');
  const me = () => api('me').then(d => setUser(d.user)).catch(() => setUser(null));
  useEffect(() => { if (localStorage.token) me(); }, []);
  useEffect(() => { Object.assign(document.documentElement.dataset, { theme, skin, pieces }); Object.assign(localStorage, { theme, skin, pieces }); }, [theme, skin, pieces]);
  const logout = () => { delete localStorage.token; setUser(null); };
  return html`<header><${Logo}/><nav>${[['ai','Kompyuter'],['online','Online'],['learn','O‘rganish'],['social','Do‘stlar'],['top','Reyting'],['me','Profil']].map(([k, n]) => html`<button class=${tab === k ? 'primary' : ''} onClick=${() => setTab(k)}>${n}</button>`)}</nav>
    <div class="row"><select aria-label="Taxta dizayni" value=${skin} onChange=${e => setSkin(e.target.value)}><option value="sky">Osmon</option><option value="wood">Yog‘och</option><option value="mint">Yalpiz</option></select>
    <select aria-label="Dona dizayni" value=${pieces} onChange=${e => setPieces(e.target.value)}><option value="classic">Klassik</option><option value="royal">Shohona</option><option value="neon">Neon</option></select>
    <button onClick=${() => setTheme(theme === 'dark' ? 'light' : 'dark')}>${theme === 'dark' ? 'Yorug‘' : 'Tungi'}</button></div></header>
    <main key=${tab}>${tab === 'ai' ? html`<${Computer}/>` : tab === 'learn' ? html`<${Learn} Board=${Board}/>` : tab === 'top' ? html`<${Leaders}/>` : !user ? html`<${Auth} done=${me}/>` : tab === 'social' ? html`<${Social} api=${api}/>` : tab === 'online' ? html`<${Online} user=${user}/>` : html`<${Profile} logout=${logout}/>`}</main>`;
}
ReactDOM.createRoot(document.getElementById('root')).render(html`<${App}/>`);
