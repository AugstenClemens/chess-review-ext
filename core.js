// Pure logic, shared by content.js and test.js. A position is {"52": "wp"}: file+rank -> piece.
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const other = c => (c === 'w' ? 'b' : 'w');
const sq = (f, r) => `${f}${r}`;
const alg = s => 'abcdefgh'[s[0] - 1] + s[1];
const key = pos => Object.keys(pos).sort().map(s => s + pos[s]).join('');

const START = {};
[...'rnbqkbnr'].forEach((p, i) => {
  START[sq(i + 1, 1)] = 'w' + p; START[sq(i + 1, 2)] = 'wp';
  START[sq(i + 1, 7)] = 'bp'; START[sq(i + 1, 8)] = 'b' + p;
});

function applyMove(pos, from, to, promo) {
  const next = { ...pos };
  const piece = next[from];
  delete next[from];
  if (piece[1] === 'p' && from[0] !== to[0] && !pos[to]) delete next[sq(to[0], from[1])]; // en passant
  if (piece[1] === 'k' && Math.abs(to[0] - from[0]) === 2) { // castling
    const rook = sq(to[0] === '7' ? 8 : 1, from[1]);
    next[sq(to[0] === '7' ? 6 : 4, from[1])] = next[rook];
    delete next[rook];
  }
  next[to] = promo ? piece[0] + promo : piece;
  return next;
}

// The move that turns prev into cur, limited to the squares chess.com highlights as "last move".
function detectMove(prev, cur, highlights) {
  const want = key(cur);
  for (const from of highlights) {
    for (const to of highlights) {
      const a = prev[from], b = cur[to];
      if (from === to || !a || !b || cur[from] || a[0] !== b[0] || prev[to]?.[0] === a[0]) continue;
      if (a[1] === 'p' && (to[1] - from[1]) * (a[0] === 'w' ? 1 : -1) <= 0) continue;
      const promo = a === b ? '' : b[1];
      if (promo && !(a[1] === 'p' && (to[1] === '8' || to[1] === '1'))) continue;
      if (key(applyMove(prev, from, to, promo)) === want) return { from, to, promo, color: a[0] };
    }
  }
  return null;
}

// shortcut: castling rights are guessed from home squares (the DOM has no history); only wrong
// after a king or rook left and came back.
function toFen(pos, turn, lastMove) {
  const rows = [];
  for (let r = 8; r >= 1; r--) {
    let row = '', gap = 0;
    for (let f = 1; f <= 8; f++) {
      const p = pos[sq(f, r)];
      if (!p) { gap++; continue; }
      row += (gap || '') + (p[0] === 'w' ? p[1].toUpperCase() : p[1]);
      gap = 0;
    }
    rows.push(row + (gap || ''));
  }
  let castle = '';
  if (pos['51'] === 'wk') castle += (pos['81'] === 'wr' ? 'K' : '') + (pos['11'] === 'wr' ? 'Q' : '');
  if (pos['58'] === 'bk') castle += (pos['88'] === 'br' ? 'k' : '') + (pos['18'] === 'br' ? 'q' : '');
  let ep = '-';
  if (lastMove && pos[lastMove.to]?.[1] === 'p' && Math.abs(lastMove.to[1] - lastMove.from[1]) === 2) {
    ep = alg(sq(lastMove.to[0], (+lastMove.to[1] + +lastMove.from[1]) / 2));
  }
  return `${rows.join('/')} ${turn} ${castle || '-'} ${ep} 0 1`;
}

// Stockfish crashes on impossible positions, e.g. when the king of the side that just moved can be taken.
function validPosition(pos, turn) {
  const squares = Object.keys(pos);
  if (!['wk', 'bk'].every(k => squares.filter(s => pos[s] === k).length === 1)) return false;
  if (squares.some(s => pos[s][1] === 'p' && (s[1] === '1' || s[1] === '8'))) return false;
  return !attackers(pos, squares.find(s => pos[s] === other(turn) + 'k'), turn).length;
}

function attackers(pos, target, color) {
  const [tf, tr] = [+target[0], +target[1]];
  return Object.keys(pos).filter(s => {
    if (pos[s][0] !== color) return false;
    const type = pos[s][1];
    const df = tf - s[0], dr = tr - s[1];
    const [af, ar] = [Math.abs(df), Math.abs(dr)];
    if (type === 'p') return af === 1 && dr === (color === 'w' ? 1 : -1);
    if (type === 'n') return af * ar === 2;
    if (type === 'k') return Math.max(af, ar) === 1;
    const straight = (df === 0) !== (dr === 0), diagonal = af === ar && af > 0;
    if (!((type !== 'b' && straight) || (type !== 'r' && diagonal))) return false;
    for (let i = 1; i < Math.max(af, ar); i++) {
      if (pos[sq(+s[0] + i * Math.sign(df), +s[1] + i * Math.sign(dr))]) return false;
    }
    return true;
  });
}

// One move-list entry (SAN) played on pos by color; null if it cannot be read.
function sanMove(pos, san, color) {
  let text = san.replace(/[+#!?\s()]/g, '').replace(/0/g, 'O');
  // With piece icons a promotion can read "e8=", "e8", "e8=♕" or "Qe8=": normalise to "e8=Q".
  text = text.replace(/[♕♛]/, 'Q').replace(/[♖♜]/, 'R').replace(/[♗♝]/, 'B').replace(/[♘♞]/, 'N');
  const p = /^([QRBN])?((?:[a-h]x)?[a-h][18])(=?)([QRBN])?$/.exec(text);
  // shortcut: with no readable piece a queen is assumed; a wrong guess shows up as "cannot read move".
  if (p && (!p[1] || p[3])) text = `${p[2]}=${p[4] || p[1] || 'Q'}`;
  const home = color === 'w' ? 1 : 8;
  if (text === 'O-O' || text === 'O-O-O') return { from: sq(5, home), to: sq(text === 'O-O' ? 7 : 3, home), promo: '', color };
  const m = /^([KQRBN])?([a-h])?([1-8])?(x)?([a-h])([1-8])(?:=?([QRBN]))?$/.exec(text);
  if (!m) return null;
  const [, piece, fromFile, fromRank, capture, toFile, toRank, promotion] = m;
  const type = piece ? piece.toLowerCase() : 'p';
  const to = sq(toFile.charCodeAt(0) - 96, toRank);
  const file = fromFile && fromFile.charCodeAt(0) - 96;
  const step = color === 'w' ? 1 : -1;
  let from;
  if (type === 'p') {
    const f = capture ? file : +to[0], one = sq(f, to[1] - step);
    from = [pos[one] ? one : sq(f, to[1] - 2 * step)].filter(s => pos[s] === color + 'p');
  } else {
    from = attackers(pos, to, color).filter(s => pos[s][1] === type && (!file || +s[0] === file) && (!fromRank || s[1] === fromRank));
    if (from.length > 1) from = from.filter(s => { // a pinned piece cannot be the one that moved
      const next = applyMove(pos, s, to);
      return !attackers(next, Object.keys(next).find(k => next[k] === color + 'k'), other(color)).length;
    });
  }
  return from.length === 1 ? { from: from[0], to, promo: promotion ? promotion.toLowerCase() : '', color } : null;
}

// shortcut: only the moved piece is checked and pins are ignored; a full exchange search
// would be needed to catch sacrifices of other pieces.
function isSacrifice(prev, cur, { from, to, color }) {
  const type = prev[from][1];
  if (type === 'p' || type === 'k') return false;
  if (VALUE[type] - (VALUE[prev[to]?.[1]] || 0) < 2) return false;
  const enemy = attackers(cur, to, other(color));
  if (!enemy.length) return false;
  const defended = attackers(cur, to, color).length > 0;
  return enemy.some(s => VALUE[cur[s][1]] < VALUE[type]) || !defended;
}

// shortcut: a short list of main lines, not a full opening database.
const OPENINGS = `
e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8
e2e4 e7e5 g1f3 b8c6 f1b5 g8f6 e1g1 f6e4 d2d4
e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1
e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8e7
e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 c6a5
e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 d4c6 b7c6
e2e4 e7e5 g1f3 b8c6 b1c3 g8f6 f1b5
e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4 d2d4
e2e4 e7e5 g1f3 d7d6 d2d4
e2e4 e7e5 b1c3 g8f6 f2f4
e2e4 e7e5 f2f4 e5f4 g1f3
e2e4 e7e5 f1c4 g8f6 d2d3
e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6
e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6
e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e5
e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 a7a6
e2e4 c7c5 b1c3 b8c6 g2g3
e2e4 c7c5 c2c3 g8f6 e4e5 f6d5
e2e4 e7e6 d2d4 d7d5 b1c3 g8f6
e2e4 e7e6 d2d4 d7d5 e4e5 c7c5 c2c3 b8c6 g1f3
e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5
e2e4 c7c6 d2d4 d7d5 e4e5 c8f5
e2e4 d7d5 e4d5 d8d5 b1c3 d5a5
e2e4 d7d6 d2d4 g8f6 b1c3 g7g6
e2e4 g8f6 e4e5 f6d5 d2d4 d7d6
d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8
d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4
d2d4 d7d5 c2c4 d5c4 g1f3 g8f6 e2e3
d2d4 d7d5 g1f3 g8f6 c1f4 e7e6 e2e3
d2d4 d7d5 c1f4 g8f6 e2e3 c7c5
d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8
d2d4 g8f6 c2c4 g7g6 b1c3 d7d5 c4d5 f6d5
d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3
d2d4 g8f6 c2c4 e7e6 g1f3 b7b6 g2g3
d2d4 g8f6 c2c4 c7c5 d4d5
d2d4 f7f5 g2g3 g8f6
c2c4 e7e5 b1c3 g8f6 g1f3 b8c6
c2c4 g8f6 b1c3 e7e6
g1f3 d7d5 g2g3 g8f6 f1g2
g1f3 g8f6 c2c4 g7g6`;

const BOOK = new Set();
for (const line of OPENINGS.trim().split('\n')) {
  let pos = START;
  for (const uci of line.split(' ')) {
    const n = i => sq(uci.charCodeAt(i) - 96, uci[i + 1]);
    const color = pos[n(0)][0];
    pos = applyMove(pos, n(0), n(2));
    BOOK.add(color + key(pos));
  }
}

// Win chance 0..1 for the side to move.
const winChance = ({ cp, mate }) =>
  mate !== undefined ? (mate > 0 ? 1 : 0) : 1 / (1 + Math.exp(-0.00368208 * cp));

// Lichess' published accuracy curve. losses: win chance given away per move (0..1) by one player.
// Mean of the average and the harmonic mean, so a few bad moves are not averaged away.
function accuracy(losses) {
  const scores = losses.map(l => Math.min(100, Math.max(1, 103.1668 * Math.exp(-4.354 * l) - 3.1669)));
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const harmonic = scores.length / scores.reduce((a, b) => a + 1 / b, 0);
  return (mean + harmonic) / 2;
}

// before/after: engine lines [{move, cp|mate}] of the positions around the move (MultiPV 2).
function classify({ prev, cur, move, before, after, prevLoss = 0, recapture = false }) {
  const uci = alg(move.from) + alg(move.to) + move.promo;
  const isBest = before[0].move === uci;
  const best = winChance(before[0]);
  const played = 1 - winChance(after[0]);
  const loss = isBest ? 0 : Math.max(0, best - played);
  const second = before[1] && winChance(before[1]);
  const done = id => ({ id, loss });

  if (BOOK.has(move.color + key(cur)) && loss < 0.1) return done('book');
  if (before.length === 1) return done('forced');
  if (after[0].move && loss <= 0.02 && isSacrifice(prev, cur, move) && played >= 0.45 && !(second > 0.95)) return done('brilliant');
  if (isBest && !recapture && best - second >= 0.15) return done('great');
  if (isBest) return done('best');
  if (prevLoss >= 0.1 && loss >= 0.1) return done('miss');
  if (loss <= 0.02) return done('excellent');
  if (loss <= 0.05) return done('good');
  if (loss <= 0.1) return done('inaccuracy');
  if (loss <= 0.2) return done('mistake');
  return done('blunder');
}

// Rates every move that has engine lines on both sides; the rest stay null. Same inputs as the live badges.
// game: [{pos, color (side to move), last}], fens/evals: position -> engine lines.
function rateGame(game, fens, evals) {
  const out = { moves: [null], w: { losses: [], counts: {} }, b: { losses: [], counts: {} } };
  let prevLoss;
  for (let i = 1; i < game.length; i++) {
    const before = evals.get(fens[i - 1]), after = evals.get(fens[i]);
    if (!before || !after) { out.moves.push(null); prevLoss = undefined; continue; }
    const move = { ...game[i].last, prev: game[i - 1].pos };
    const r = classify({ prev: move.prev, cur: game[i].pos, move, before, after, prevLoss, recapture: game[i - 1].last?.to === move.to });
    out.moves.push({ ...r, before, after });
    out[move.color].losses.push(r.loss);
    out[move.color].counts[r.id] = (out[move.color].counts[r.id] || 0) + 1;
    prevLoss = Math.max(0, winChance(before[0]) + winChance(after[0]) - 1);
  }
  for (const color of 'wb') out[color].accuracy = out[color].losses.length ? accuracy(out[color].losses).toFixed(1) : '–';
  return out;
}

// UCI client. send() writes a command; feed every engine output line to onLine().
function createEngine(send, depth = 14, onDead = () => {}, timeout = 20000) {
  let job = null, chain = Promise.resolve();
  const cache = new Map();
  send('setoption name MultiPV value 2');
  // Runs one search at a time. No answer within the timeout means the engine died.
  const run = (commands, limit, after = []) => {
    const result = chain.then(() => new Promise(resolve => {
      const timer = setTimeout(() => { job = null; resolve([]); onDead(); }, limit);
      job = { lines: [], resolve, timer, after };
      commands.forEach(send);
    }));
    chain = result;
    return result;
  };
  return {
    onLine(text) {
      if (!job) return;
      const info = /^info .*?score (cp|mate) (-?\d+)(?! (?:lower|upper)bound)(?:.*? pv (.+))?/.exec(text);
      const rank = / multipv (\d+)/.exec(text)?.[1] || 1;
      if (info) {
        const pv = info[3]?.split(' ') || [];
        job.lines[rank - 1] = { [info[1]]: +info[2], move: pv[0], pv };
      }
      if (text.startsWith('bestmove')) {
        const j = job;
        job = null;
        clearTimeout(j.timer);
        j.lines.best = text.split(' ')[1];
        j.after.forEach(send); // before the next queued search starts
        j.resolve(j.lines);
      }
    },
    // deeper = a slower, stronger search of the same position (cached separately).
    analyse(fen, searchDepth = depth, limit = timeout) {
      const id = fen + '|' + searchDepth;
      if (!cache.has(id)) cache.set(id, run(['position fen ' + fen, 'go depth ' + searchDepth], limit));
      return cache.get(id);
    },
    // The coach's reply: a weakened engine (skill 0-20), then back to full strength for analysis.
    async move(fen, skill, ms = 600) {
      const lines = await run(['setoption name Skill Level value ' + skill, 'setoption name MultiPV value 1',
        'position fen ' + fen, 'go movetime ' + ms], timeout, ['setoption name Skill Level value 20', 'setoption name MultiPV value 2']);
      return lines.best;
    },
  };
}

if (typeof module !== 'undefined') {
  module.exports = { VALUE, START, key, alg, other, applyMove, detectMove, sanMove, winChance, toFen, validPosition, isSacrifice, classify, accuracy, rateGame, createEngine };
}
