import htm from '/vendor/htm/htm.module.js';
import { Chess } from '/vendor/chess/chess.js';
import { PUZZLES, LESSONS, OPENINGS } from './data.js';
const { useState, useEffect, useRef } = React;
const html = htm.bind(React.createElement);

export function Learn({ Board }) {
  const day = Math.floor(Date.now() / 86400000) % PUZZLES.length;
  const [mode, setMode] = useState('daily'), [i, setI] = useState(day), [msg, setMsg] = useState(''), [, redraw] = useState(0);
  const game = useRef(new Chess(PUZZLES[day])).current;
  const open = (m, n) => { setMode(m); setI(n); setMsg(''); if (m === 'open') game.reset(); else game.load(m === 'lesson' ? LESSONS[n][2] : PUZZLES[n]); redraw(x => x + 1); };
  const move = mv => {
    game.move(mv);
    if (mode === 'daily' || mode === 'puzzle') {
      if (game.isCheckmate()) { setMsg('To‘g‘ri, mot!'); if (mode === 'daily') localStorage.daily = new Date().toISOString().slice(0, 10); }
      else { game.undo(); setMsg('Bu mot emas. Qayta urinib ko‘ring.'); }
    }
    redraw(x => x + 1);
  };
  const played = game.history();
  const book = OPENINGS.filter(([, l]) => played.every((m, k) => l.split(' ')[k] === m));
  const solved = localStorage.daily === new Date().toISOString().slice(0, 10);
  return html`<div class="play"><${Board} game=${game} flip=${game.turn() === 'b' && mode !== 'open' && mode !== 'lesson'} canMove=${!game.isGameOver()} onMove=${move}/><aside>
    <div class="row">${[['daily','Kunlik',day],['puzzle','Masalalar',0],['lesson','Darslar',0],['open','Debyutlar',0]].map(([m, n, k]) => html`<button class=${mode === m ? 'primary' : ''} onClick=${() => open(m, k)}>${n}</button>`)}</div>
    ${mode === 'daily' && html`<h2>Bugungi topshiriq</h2><p>Bir yurishda mot qiling.${solved ? ' Bugun bajarildi ✓' : ''}</p>`}
    ${mode === 'puzzle' && html`<h2>Masala ${i + 1}/${PUZZLES.length}</h2><p>Bir yurishda mot qiling.</p><button onClick=${() => open('puzzle', (i + 1) % PUZZLES.length)}>Keyingi masala</button>`}
    ${mode === 'lesson' && html`<h2>${LESSONS[i][0]}</h2><p>${LESSONS[i][1]}</p><div class="row">${LESSONS.map((l, k) => html`<button onClick=${() => open('lesson', k)}>${l[0]}</button>`)}</div>`}
    ${mode === 'open' && html`<h2>${played.length ? book[0]?.[0] || 'Kitobdan tashqari' : 'Debyutni tanlang'}</h2><p>${played.join(' ')}</p>
      <div class="row">${[...new Set(book.map(([, l]) => l.split(' ')[played.length]).filter(Boolean))].map(m => html`<button onClick=${() => move(m)}>${m}</button>`)}</div>
      <button onClick=${() => open('open', 0)}>Boshidan</button>`}
    <p role="status">${msg}</p></aside></div>`;
}

export function Social({ api }) {
  const [f, setF] = useState([]), [t, setT] = useState([]), [name, setName] = useState(''), [title, setTitle] = useState(''), [err, setErr] = useState('');
  const get = () => Promise.all([api('friends').then(setF), api('tournaments').then(setT)]).catch(e => setErr(e.message));
  const act = (path, body) => api(path, body).then(() => { setErr(''); get(); }).catch(e => setErr(e.message));
  useEffect(() => { get(); }, []);
  return html`<div class="card"><h2>Do‘stlar</h2><div class="row"><input placeholder="Foydalanuvchi nomi" value=${name} onInput=${e => setName(e.target.value)}/><button onClick=${() => act('friends', { username: name })}>Qo‘shish</button></div>
    ${f.map(u => html`<div class="player"><span>${u.username} (${u.elo})</span><span>${u.online ? '🟢 Onlayn' : 'Oflayn'}</span></div>`)}
    <h2>Turnirlar</h2><p>24 soat davomida ishtirokchilar o‘rtasidagi online o‘yinlar hisoblanadi.</p>
    <div class="row"><input placeholder="Turnir nomi" value=${title} onInput=${e => setTitle(e.target.value)}/><button onClick=${() => act('tournaments', { name: title })}>Yaratish</button></div>
    ${t.map(x => { const done = new Date(x.ends) < new Date(); return html`<div><div class="player"><b>${x.name}</b>${done ? 'Tugagan' : x.joined ? 'Qatnashyapsiz' : html`<button onClick=${() => act('join', { id: x.id })}>Qo‘shilish</button>`}</div>
      ${x.table.map((p, k) => html`<div>${k + 1}. ${p.username}: ${p.points} ochko</div>`)}</div>`; })}
    <p role="alert">${err}</p></div>`;
}
