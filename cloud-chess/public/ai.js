import { Chess } from '/vendor/chess/chess.js';
const V = { p:100, n:320, b:330, r:500, q:900, k:0 };
function evaluate(g) {
  let s = 0;
  g.board().forEach((row, r) => row.forEach((p, f) => {
    if (p) s += (p.color === 'w' ? 1 : -1) * (V[p.type] + (p.type === 'k' ? 0 : 14 - 2 * (Math.abs(3.5 - r) + Math.abs(3.5 - f))));
  }));
  return g.turn() === 'w' ? s : -s;
}
function search(g, d, a, b) {
  const moves = g.moves({ verbose: true });
  if (!moves.length) return g.inCheck() ? -100000 - d : 0;
  if (d === 0) return evaluate(g);
  moves.sort((x, y) => (V[y.captured] || 0) - (V[x.captured] || 0));
  for (const m of moves) {
    g.move(m); const s = -search(g, d - 1, -b, -a); g.undo();
    if (s >= b) return b;
    if (s > a) a = s;
  }
  return a;
}
const score = (g, m, d) => { g.move(m); const s = -search(g, d - 1, -1e9, 1e9); g.undo(); return s; };
export function bestMove(g, level) {
  const depth = [1,1,2,2,3][level - 1], noise = [400,120,80,20,0][level - 1];
  return g.moves({ verbose: true }).map(m => ({ m, s: score(g, m, depth) + Math.random() * noise })).sort((a, b) => b.s - a.s)[0].m;
}
export function analyze(history) {
  const g = new Chess(), out = [];
  history.forEach((san, i) => {
    const all = g.moves({ verbose: true }).map(m => ({ san: m.san, s: score(g, m, 2) })).sort((a, b) => b.s - a.s);
    const loss = all[0].s - all.find(x => x.san === san).s;
    if (loss >= 90) out.push(`${Math.floor(i / 2) + 1}${i % 2 ? '...' : '.'} ${san}: ${loss >= 250 ? 'qo‘pol xato' : 'noaniqlik'}. Yaxshiroq: ${all[0].san}`);
    g.move(san);
  });
  return out.length ? out : ['Jiddiy xato topilmadi.'];
}
