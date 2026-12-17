// Review page: replays the game it was given, rates every move with a small pool of Stockfish workers.
// Everything runs in this tab; nothing leaves the PC.
(() => {
  const $ = id => document.getElementById(id);
  const mk = (tag, cls, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
  const fail = text => { $('app').textContent = text; };

  let data;
  try { data = JSON.parse(decodeURIComponent(location.hash.slice(1))); } catch { /* handled below */ }
  if (!data?.sans?.length) return fail('No game received. Open a finished game on chess.com and press "Start review".');
  document.title = `${data.white} vs ${data.black}: review`;
  $('title').textContent = `${data.white} vs ${data.black}`;

  // Replay the game from the move list.
  const game = [{ pos: START, color: 'w' }];
  for (const san of data.sans) {
    const prev = game[game.length - 1];
    const move = sanMove(prev.pos, san, prev.color);
    if (!move) return fail(`Cannot read move ${Math.ceil(game.length / 2)} "${san}".`);
    game.push({ pos: applyMove(prev.pos, move.from, move.to, move.promo), color: other(prev.color), last: move });
  }
  const fens = game.map(g => toFen(g.pos, g.color, g.last));

  // ---- engines: several workers, always working on the position closest to the one on screen ----
  const evals = new Map(); // FEN -> engine lines
  const inflight = new Set(), failures = new Map();
  let cur = game.length - 1, flipped = false, rating = rateGame(game, fens, evals), dirty = true;

  function makeEngine() {
    const handle = { worker: new Worker('engine/stockfish-19-lite-single.js') };
    handle.eng = createEngine(cmd => handle.worker.postMessage(cmd), 14, () => {});
    handle.worker.onmessage = e => handle.eng.onLine(e.data);
    return handle;
  }
  const nextIndex = () => {
    let best = -1;
    fens.forEach((f, i) => {
      if (evals.has(f) || inflight.has(i) || (failures.get(i) || 0) >= 2) return;
      if (best < 0 || Math.abs(i - cur) < Math.abs(best - cur)) best = i;
    });
    return best;
  };
  async function work() {
    let h;
    try { h = makeEngine(); } catch { return fail('The engine could not start in this browser.'); }
    for (let i = nextIndex(); i >= 0; i = nextIndex()) {
      inflight.add(i);
      const lines = await h.eng.analyse(fens[i]);
      inflight.delete(i);
      if (lines[0]) evals.set(fens[i], lines);
      else { failures.set(i, (failures.get(i) || 0) + 1); h.worker.terminate(); h = makeEngine(); }
      dirty = true;
      schedule();
    }
    h.worker.terminate();
  }
  const workers = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2));
  Promise.all(Array.from({ length: workers }, work)).then(() => { dirty = true; schedule(); });

  // ---- small helpers ----
  const say = d => { try { return explain(d); } catch { return { title: LABEL[d.id], roast: '', reason: '', better: '' }; } };
  const GLYPH = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
  const icon = (id, cls = 'ic') => { const s = el('span', ''); s.className = cls; s.append(makeIcon(id)); s.setAttribute('role', 'img'); s.setAttribute('aria-label', STYLE[id][2]); return s; };
  const whiteWin = i => { // 0..1 from White's side, or undefined while unanalysed
    const line = evals.get(fens[i])?.[0];
    return line && (game[i].color === 'w' ? winChance(line) : 1 - winChance(line));
  };
  const evalLabel = i => {
    const line = evals.get(fens[i])?.[0];
    if (!line) return '…';
    const sign = game[i].color === 'w' ? 1 : -1;
    if (line.mate !== undefined) return 'M' + Math.abs(line.mate);
    const v = (sign * line.cp) / 100;
    return (v > 0 ? '+' : '') + v.toFixed(1);
  };

  // ---- rendering ----
  const squareName = (file, rank) => `${file}${rank}`;
  function renderBoard() {
    const { pos, last } = game[cur];
    const r = rating.moves[cur];
    const squares = [];
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const file = flipped ? 8 - col : col + 1, rank = flipped ? row + 1 : 8 - row;
        const name = squareName(file, rank);
        const sq = el('div', '');
        sq.className = 'sq ' + ((file + rank) % 2 ? 'l' : 'd') + (last && (name === last.from || name === last.to) ? ' hl' : '');
        if (col === 0) sq.append(mk('span', 'coord', String(rank)));
        else if (row === 7) sq.append(mk('span', 'coord', 'abcdefgh'[file - 1]));
        const piece = pos[name];
        if (piece) {
          sq.append(mk('span', 'pc ' + piece[0], GLYPH[piece[1]] + '\uFE0E'));
        }
        if (last && name === last.to && r) sq.append(icon(r.id, 'badge'));
        squares.push(sq);
      }
    }
    $('board').replaceChildren(...squares);
    // The engine's better move as an arrow, only where the played move was poor.
    if (r && ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(r.id) && r.before[0].move && r.before[0].move !== alg(last.from) + alg(last.to) + last.promo) {
      const uci = r.before[0].move;
      const at = sq => { const f = sq.charCodeAt(0) - 97, rk = +sq[1]; return [((flipped ? 7 - f : f) + .5) * 10, ((flipped ? rk - 1 : 8 - rk) + .5) * 10]; };
      const [x1, y1] = at(uci.slice(0, 2)), [x2, y2] = at(uci.slice(2, 4));
      const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', '0 0 80 80');
      svg.setAttribute('class', 'arrow');
      svg.setAttribute('aria-hidden', 'true');
      const line = document.createElementNS(ns, 'line');
      const angle = Math.atan2(y2 - y1, x2 - x1);
      for (const [k, v] of Object.entries({ x1, y1, x2: x2 - 2.6 * Math.cos(angle), y2: y2 - 2.6 * Math.sin(angle), stroke: '#81b64c', 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: .85 })) line.setAttribute(k, v);
      const head = document.createElementNS(ns, 'polygon');
      const hx = x2 - Math.cos(angle) * 0.2, hy = y2 - Math.sin(angle) * 0.2, s = 3.4;
      head.setAttribute('points', [[hx, hy], [hx - s * Math.cos(angle - .5), hy - s * Math.sin(angle - .5)], [hx - s * Math.cos(angle + .5), hy - s * Math.sin(angle + .5)]].map(p => p.join(',')).join(' '));
      head.setAttribute('fill', '#81b64c');
      head.setAttribute('opacity', .85);
      svg.append(line, head);
      $('board').append(svg);
    }
  }

  function renderEval() {
    const w = whiteWin(cur);
    const pct = w === undefined ? 50 : w * 100;
    $('evalfill').style.height = (flipped ? 100 - pct : pct) + '%';
    $('evalfill').style.background = flipped ? '#403d39' : '#fff';
    $('evalbar').style.background = flipped ? '#fff' : '#403d39';
    const text = $('evaltext');
    text.textContent = evalLabel(cur);
    const whiteAhead = (w ?? 0.5) >= 0.5;
    text.className = whiteAhead !== flipped ? 'bottom' : 'top';
  }

  function renderPlayers() {
    const row = (color, name) => { const d = mk('div', ''); d.append(mk('span', '', (color === 'w' ? '\u25CB ' : '\u25CF ') + name), mk('span', 'acc', rating[color].losses.length ? rating[color].accuracy : '')); return d; };
    const top = row(flipped ? 'w' : 'b', flipped ? data.white : data.black), bottom = row(flipped ? 'b' : 'w', flipped ? data.black : data.white);
    $('top').replaceChildren(...top.childNodes);
    $('bottom').replaceChildren(...bottom.childNodes);
  }

  function renderSummary() {
    const table = document.createElement('table');
    const head = table.createTHead().insertRow();
    head.append(el('th', '', ''), el('th', '', data.white), el('th', '', ''), el('th', '', data.black));
    const acc = table.createTBody().insertRow();
    const cell = (text, cls = '') => { const c = el('td', ''); c.textContent = text; c.className = cls; return c; };
    acc.append(cell('Accuracy'), cell(rating.w.accuracy, 'big'), cell(''), cell(rating.b.accuracy, 'big'));
    for (const id of STYLE_ORDER) {
      const w = rating.w.counts[id] || 0, b = rating.b.counts[id] || 0;
      if (!w && !b) continue;
      const row = table.tBodies[0].insertRow();
      const mid = el('td', ''); mid.append(icon(id));
      row.append(cell(STYLE[id][2]), cell(w, w ? '' : 'zero'), mid, cell(b, b ? '' : 'zero'));
    }
    $('summary').replaceChildren(table);
  }

  function renderGraph() {
    const n = game.length, ns = 'http://www.w3.org/2000/svg';
    const x = i => (i / (n - 1)) * 400, y = i => 64 - whiteWin(i) * 64;
    let d = 'M0 64';
    for (let i = 0; i < n; i++) if (whiteWin(i) !== undefined) d += ` L${x(i).toFixed(1)} ${y(i).toFixed(1)}`;
    d += ` L${x(n - 1)} 64 Z`;
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', '#fff');
    const mid = document.createElementNS(ns, 'line');
    for (const [k, v] of Object.entries({ x1: 0, x2: 400, y1: 32, y2: 32, stroke: '#888', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' })) mid.setAttribute(k, v);
    const mark = document.createElementNS(ns, 'line');
    for (const [k, v] of Object.entries({ x1: x(cur), x2: x(cur), y1: 0, y2: 64, stroke: '#81b64c', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' })) mark.setAttribute(k, v);
    $('graph').replaceChildren(path, mid, mark);
  }

  function renderMoves() {
    const rows = [];
    for (let i = 1; i < game.length; i += 2) {
      const row = el('div', '');
      row.className = 'mrow';
      row.append(mk('span', 'n', Math.ceil(i / 2) + '.'));
      for (const j of [i, i + 1]) {
        if (j >= game.length) break;
        const b = el('button', '', data.sans[j - 1]);
        b.type = 'button';
        b.className = 'mv' + (j === cur ? ' on' : '');
        b.dataset.i = j;
        if (rating.moves[j]) b.append(icon(rating.moves[j].id));
        row.append(b);
      }
      rows.push(row);
    }
    $('moves').replaceChildren(...rows);
    const on = $('moves').querySelector('.on'); // scroll the list only, never the whole page
    if (on) $('moves').scrollTop = on.offsetTop - $('moves').clientHeight / 2;
  }

  const deepResults = new Map(); // ply -> {id, out} | 'running'
  let deepHandle;
  async function deepAnalyse(i) {
    if (deepResults.has(i)) return;
    deepResults.set(i, 'running');
    schedule();
    try {
      deepHandle ??= makeEngine();
      const before = await deepHandle.eng.analyse(fens[i - 1], 22, 120000);
      const after = before[0] && await deepHandle.eng.analyse(fens[i], 22, 120000);
      if (!after?.[0]) { deepHandle.worker.terminate(); deepHandle = undefined; return deepResults.delete(i); }
      const move = { ...game[i].last, prev: game[i - 1].pos };
      const prevLoss = rating.moves[i - 1] ? Math.max(0, winChance(rating.moves[i - 1].before[0]) + winChance(rating.moves[i - 1].after[0]) - 1) : undefined;
      const { id } = classify({ prev: move.prev, cur: game[i].pos, move, before, after, prevLoss, recapture: game[i - 1].last?.to === move.to });
      deepResults.set(i, { id, out: say({ prev: move.prev, cur: game[i].pos, move, before, after, id }) });
    } catch { deepResults.delete(i); }
    schedule();
  }

  function renderCoach() {
    const box = $('coach');
    const r = rating.moves[cur];
    const kids = [];
    const p = (cls, text) => { const e = el('p', ''); e.className = cls; e.textContent = text; return e; };
    if (cur === 0) kids.push(p('muted', 'Pick a move to hear what I think of it.'));
    else if (!r) kids.push(p('muted', 'Still analysing this move…'));
    else {
      const out = say({ prev: game[cur - 1].pos, cur: game[cur].pos, move: { ...game[cur].last, prev: game[cur - 1].pos }, before: r.before, after: r.after, id: r.id });
      const head = el('div', ''); head.className = 'head';
      head.append(icon(r.id), el('span', '', out.title));
      kids.push(head, p('roast', out.roast));
      if (out.reason) kids.push(p('', out.reason));
      if (out.better) kids.push(p('muted', out.better));
      const d = deepResults.get(cur);
      if (d && d !== 'running') {
        const wrap = el('div', ''); wrap.className = 'deep';
        wrap.append(p('', `Deep analysis (depth 22): ${d.out.title}`));
        if (d.out.reason) wrap.append(p('', d.out.reason));
        if (d.out.better) wrap.append(p('muted', d.out.better));
        kids.push(wrap);
      } else {
        const b = el('button', '', d === 'running' ? 'Thinking hard…' : 'Deep analysis');
        b.type = 'button';
        b.className = 'btn';
        b.disabled = d === 'running';
        b.addEventListener('click', () => deepAnalyse(cur));
        kids.push(b);
      }
    }
    box.replaceChildren(...kids);
  }

  let frame;
  function schedule() { frame ??= requestAnimationFrame(render); }
  function render() {
    frame = undefined;
    if (dirty) { rating = rateGame(game, fens, evals); dirty = false; }
    const done = fens.filter(f => evals.has(f)).length;
    $('status').textContent = done < fens.length ? `Analysing ${Math.floor((done / fens.length) * 100)}%` : 'Analysis complete';
    renderBoard(); renderEval(); renderPlayers(); renderSummary(); renderGraph(); renderMoves(); renderCoach();
  }

  const go = i => { cur = Math.max(0, Math.min(game.length - 1, i)); schedule(); };
  $('moves').addEventListener('click', e => { const b = e.target.closest('.mv'); if (b) go(+b.dataset.i); });
  $('graph').addEventListener('click', e => { const r = e.currentTarget.getBoundingClientRect(); go(Math.round(((e.clientX - r.left) / r.width) * (game.length - 1))); });
  document.querySelector('.nav').addEventListener('click', e => {
    const k = e.target.closest('[data-go]')?.dataset.go;
    if (k) go({ first: 0, prev: cur - 1, next: cur + 1, last: game.length - 1 }[k]);
  });
  $('flip').addEventListener('click', () => { flipped = !flipped; schedule(); });
  addEventListener('keydown', e => {
    if (e.target.closest?.('button') && (e.key === 'Enter' || e.key === ' ')) return;
    const k = { ArrowLeft: cur - 1, ArrowRight: cur + 1, Home: 0, End: game.length - 1 }[e.key];
    if (k !== undefined) { e.preventDefault(); go(k); } else if (e.key === 'f') { flipped = !flipped; schedule(); }
  });
  schedule();
})();
