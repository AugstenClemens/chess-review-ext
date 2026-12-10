// Fair play: only analysis pages, never live or daily games.
const allowed = () => /^\/analysis(\/|$)/.test(location.pathname) && !location.pathname.includes('daily');

const STYLE = {
  brilliant: ['#1baca6', '!!', 'Brilliant'],
  great: ['#5c8bb0', '!', 'Great'],
  best: ['#81b64c', '★', 'Best'],
  excellent: ['#81b64c', 'M3 10h4v11H3zM9 21V10l5-8c2 0 3 1 2 4l-1 3h6c1 0 2 1 1 3l-3 8c0 1-1 1-2 1z', 'Excellent'],
  good: ['#77a06b', '✓', 'Good'],
  book: ['#a88865', 'M3 5c3-2 6-1 8 1v14c-2-2-5-2-8-1zM21 5c-3-2-6-1-8 1v14c2-2 5-2 8-1z', 'Book'],
  forced: ['#8b8987', '→', 'Forced'],
  inaccuracy: ['#e0a800', '?!', 'Inaccuracy'],
  mistake: ['#e8833a', '?', 'Mistake'],
  miss: ['#e8645a', '✕', 'Miss'],
  blunder: ['#d9352b', '??', 'Blunder'],
  loading: ['#8b8987', '…', 'Analysing'],
};

let engine;
function startEngine() {
  if (engine) return;
  const url = chrome.runtime.getURL('engine.html');
  const origin = new URL(url).origin;
  const frame = document.createElement('iframe');
  frame.src = url;
  frame.style.display = 'none';
  let ready, own;
  const loaded = new Promise(resolve => (ready = resolve));
  const listen = e => {
    if (e.origin !== origin) return;
    if (e.data === 'ready') ready();
    else own.onLine(e.data);
  };
  addEventListener('message', listen);
  let queue = loaded;
  const send = cmd => { queue = queue.then(() => frame.contentWindow?.postMessage(cmd, origin)); };
  own = engine = createEngine(send, 14, () => { // no answer: throw it away, the next tick starts a new one
    removeEventListener('message', listen);
    frame.remove();
    engine = undefined;
  });
  document.documentElement.append(frame);
}

function readBoard(board) {
  const pos = {}, highlights = [];
  for (const el of board.children) {
    const square = /\bsquare-(\d\d)\b/.exec(el.className)?.[1];
    if (!square) continue;
    if (el.classList.contains('piece')) {
      const piece = /\b[wb][pnbrqk]\b/.exec(el.className)?.[0];
      if (piece) pos[square] = piece;
    } else if (el.classList.contains('highlight')) highlights.push(square);
  }
  return { pos, highlights };
}

const seen = new Map([[key(START), START]]); // positions shown so far, newest last
const moves = new Map(); // position key -> the move that led there
const results = new Map(); // position key -> {id, loss}

// Replays the main line from the move list, so jumping to any move works.
// shortcut: assumes the normal start position; side lines and custom setups rely on stepping through.
let listText = '';
let game = []; // main line as [{pos, color, last}], one entry per position; empty if unreadable
let problem = 'no move list found'; // shown instead of the accuracy, never fail silently

// With "figurine" notation the piece letter is an icon element, not text.
const FIGURINE = { king: 'K', queen: 'Q', rook: 'R', bishop: 'B', knight: 'N' };
function nodeText(node) {
  if (node.nodeType === 3) return node.textContent;
  const icon = node.dataset?.figurine || FIGURINE[/\b(king|queen|rook|bishop|knight)-(?:white|black)\b/.exec(node.getAttribute?.('class'))?.[1]];
  return icon || [...node.childNodes].map(nodeText).join('');
}
function readMoveList() {
  const sans = [...document.querySelectorAll('.main-line-ply .node-highlight-content')].map(el => nodeText(el).trim());
  if (sans.join() === listText) return;
  listText = sans.join();
  let pos = START, color = 'w';
  game = [{ pos, color }];
  problem = sans.length ? '' : 'no move list found';
  for (const san of sans) {
    const move = sanMove(pos, san, color);
    if (!move) { // a partial game would give a wrong accuracy
      problem = `cannot read move ${Math.ceil(game.length / 2)} "${san}"`;
      game = [];
      break;
    }
    const next = applyMove(pos, move.from, move.to, move.promo);
    seen.set(key(next), next);
    moves.set(key(next), { ...move, prev: pos, prevKey: key(pos) });
    pos = next;
    color = other(color);
    game.push({ pos, color, last: move });
  }
}

function findMove(pos, k, highlights) {
  const known = moves.get(k);
  if (known && highlights.includes(known.from) && highlights.includes(known.to)) return known;
  for (const [prevKey, prev] of [...seen].reverse()) {
    const move = detectMove(prev, pos, highlights);
    if (move) {
      const found = { ...move, prev, prevKey };
      moves.set(k, found);
      return found;
    }
  }
}

let badge, shownId;
function draw(board, square, id) {
  if (!badge) {
    badge = document.createElement('div');
    badge.setAttribute('role', 'img');
    badge.style.cssText = 'position:absolute;width:6%;aspect-ratio:1;z-index:100;pointer-events:none;transform:translate(-60%,-40%)';
  }
  const flipped = board.classList.contains('flipped');
  const col = flipped ? 8 - square[0] : square[0] - 1;
  const row = flipped ? square[1] - 1 : 8 - square[1];
  badge.style.left = Math.min((col + 1) * 12.5, 98.5) + '%';
  badge.style.top = Math.max(row * 12.5, 2) + '%';
  if (shownId !== id) {
    shownId = id;
    const [color, glyph, label] = STYLE[id];
    // Built with DOM calls, not innerHTML, as Mozilla's review requires.
    const svg = (tag, attrs) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const name in attrs) el.setAttribute(name, attrs[name]);
      return el;
    };
    const icon = svg('svg', { viewBox: '0 0 32 32', width: '100%', height: '100%', style: 'display:block;filter:drop-shadow(0 1px 2px #0008)' });
    icon.append(svg('circle', { cx: 16, cy: 16, r: 16, fill: color }));
    if (glyph.startsWith('M')) icon.append(svg('path', { d: glyph, fill: '#fff', transform: 'translate(4 4)' }));
    else {
      const text = svg('text', { x: 16, y: 22, 'text-anchor': 'middle', 'font-family': 'system-ui,sans-serif', 'font-weight': 800,
        'font-size': glyph.length > 1 ? 16 : 19, fill: '#fff', stroke: '#0007', 'stroke-width': 2.5, 'paint-order': 'stroke' });
      text.textContent = glyph;
      icon.append(text);
    }
    badge.replaceChildren(icon);
    badge.setAttribute('aria-label', label);
  }
  if (badge.parentElement !== board) board.append(badge);
}

const evals = new Map(); // FEN -> engine lines, for the accuracy of the whole game
const pills = [];
function showAccuracy(board) {
  if (game.length < 2) {
    pills[1]?.remove();
    return setPill(0, board.getBoundingClientRect(), 'Accuracy: ' + problem);
  }
  const fens = game.map(g => toFen(g.pos, g.color, g.last));
  const todo = fens.findIndex(f => !evals.has(f));
  // Start next to the move on screen, so the moves you step to next are already rated.
  const here = Math.max(0, game.findIndex(g => key(g.pos) === current) - 1);
  const next = [...fens.slice(here), ...fens.slice(0, here)].find(f => !evals.has(f));
  if (next && !background && !evaluating) { // runs only when the move on screen needs nothing
    background = true;
    startEngine();
    engine.analyse(next)
      .then(lines => lines[0] && evals.set(next, lines)) // no answer: retried next tick
      .finally(() => { background = false; schedule(); });
  }
  const losses = { w: [], b: [] };
  if (todo < 0) {
    for (let i = 1; i < game.length; i++) {
      const move = game[i].last, before = evals.get(fens[i - 1])[0], after = evals.get(fens[i])[0];
      const best = before.move === alg(move.from) + alg(move.to) + move.promo;
      losses[move.color].push(best ? 0 : Math.max(0, winChance(before) + winChance(after) - 1));
    }
  }
  const done = fens.filter(f => evals.has(f)).length;
  const rect = board.getBoundingClientRect();
  const flipped = board.classList.contains('flipped');
  [flipped ? 'w' : 'b', flipped ? 'b' : 'w'].forEach((color, below) => { // top player, bottom player
    const value = todo >= 0 ? `… ${Math.floor((done / fens.length) * 100)}% analysed`
      : losses[color].length ? accuracy(losses[color]).toFixed(1) : '–';
    setPill(below, rect, 'Accuracy ' + value);
  });
}

function setPill(below, rect, text) {
  if (!pills[below]) {
    pills[below] = document.createElement('div');
    pills[below].className = 'zb-accuracy';
    pills[below].style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;transform:translateX(-50%);padding:3px 10px;border-radius:6px;background:#1f1e1b;color:#fff;font:600 13px/18px system-ui,sans-serif;white-space:nowrap;font-variant-numeric:tabular-nums';
  }
  if (pills[below].textContent !== text) pills[below].textContent = text;
  pills[below].style.left = rect.left + rect.width / 2 + 'px';
  pills[below].style.top = Math.max(2, below ? rect.bottom + 6 : rect.top - 30) + 'px';
  if (!pills[below].isConnected) document.body.append(pills[below]);
}

let current = '', evaluating = false, background = false;
async function evaluate(k, pos, move) {
  const before = moves.get(move.prevKey);
  const turnAfter = other(move.color);
  const skip = () => results.set(k, { id: null }); // unreadable position: show nothing
  if (!validPosition(move.prev, move.color) || !validPosition(pos, turnAfter)) return skip();
  // null = give up for now (user moved on, or the engine died and gets restarted).
  const ask = async (position, turn, lastMove) => {
    if (current !== k) return null;
    startEngine();
    const lines = await engine.analyse(toFen(position, turn, lastMove));
    return lines[0] ? lines : null;
  };
  // How much the opponent's move before this one gave away (needed for "Miss").
  let prevLoss = results.get(move.prevKey)?.loss;
  if (prevLoss === undefined && before && validPosition(before.prev, before.color)) {
    const p = await ask(before.prev, before.color, moves.get(before.prevKey));
    const q = p && await ask(move.prev, move.color, before);
    if (q) prevLoss = Math.max(0, winChance(p[0]) + winChance(q[0]) - 1);
  }
  const a = await ask(move.prev, move.color, before);
  const b = a && await ask(pos, turnAfter, move);
  if (!b) return;
  results.set(k, classify({
    prev: move.prev, cur: pos, move, before: a, after: b,
    prevLoss,
    recapture: before?.to === move.to,
  }));
}

function tick() {
  const board = document.querySelector('wc-chess-board');
  if (!allowed() || !board) { pills.forEach(p => p.remove()); return badge?.remove(); }
  if (board.querySelector('.piece.dragging')) return badge?.remove();
  const { pos, highlights } = readBoard(board);
  const k = key(pos);
  readMoveList();
  const move = findMove(pos, k, highlights);
  seen.delete(k);
  seen.set(k, pos);
  current = k;
  showBadge(board, pos, k, move);
  showAccuracy(board); // after the badge, so the move on screen goes first
}

// React to board changes at once. The short delay lets chess.com finish updating the board;
// the timer only catches a board that was replaced.
let timer, observed;
const schedule = () => { timer ??= setTimeout(() => { timer = null; tick(); }, 30); };
setInterval(() => {
  const board = document.querySelector('wc-chess-board');
  if (board && board !== observed) {
    observed = board;
    new MutationObserver(schedule).observe(board, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }
  schedule();
}, 500);

function showBadge(board, pos, k, move) {
  if (!move) return badge?.remove();

  if (!results.has(k) && !evaluating) {
    evaluating = true;
    evaluate(k, pos, move).finally(() => { evaluating = false; tick(); }); // draw the result right away
  }
  const id = results.has(k) ? results.get(k).id : 'loading';
  if (!id) return badge?.remove();
  draw(board, move.to, id);
}
