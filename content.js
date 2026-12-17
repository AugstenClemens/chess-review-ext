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
    badge.replaceChildren(makeIcon(id, 'filter:drop-shadow(0 1px 2px #0008)'));
    badge.setAttribute('aria-label', STYLE[id][2]);
  }
  if (badge.parentElement !== board) board.append(badge);
}

// Built with DOM calls, not innerHTML, as Mozilla's review requires.
function makeIcon(id, style = '') {
  const [color, glyph] = STYLE[id];
  const svg = (tag, attrs) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const name in attrs) el.setAttribute(name, attrs[name]);
    return el;
  };
  const icon = svg('svg', { viewBox: '0 0 32 32', width: '100%', height: '100%', style: 'display:block;' + style });
  icon.append(svg('circle', { cx: 16, cy: 16, r: 16, fill: color }));
  if (glyph.startsWith('M')) icon.append(svg('path', { d: glyph, fill: '#fff', transform: 'translate(4 4)' }));
  else {
    const text = svg('text', { x: 16, y: 22, 'text-anchor': 'middle', 'font-family': 'system-ui,sans-serif', 'font-weight': 800,
      'font-size': glyph.length > 1 ? 16 : 19, fill: '#fff', stroke: '#0007', 'stroke-width': 2.5, 'paint-order': 'stroke' });
    text.textContent = glyph;
    icon.append(text);
  }
  return icon;
}

const el = (tag, css, ...kids) => {
  const e = document.createElement(tag);
  e.style.cssText = css;
  e.append(...kids);
  return e;
};

const evals = new Map(); // FEN -> engine lines, for rating the whole game
let card, cardSig = '', overview, overviewFor = '';

// Rates every main-line move from the cached engine lines. Same inputs as evaluate(), so the same verdicts as the badges.
function rateGame(fens) {
  const out = { w: { losses: [], counts: {} }, b: { losses: [], counts: {} } };
  let prevLoss;
  for (let i = 1; i < game.length; i++) {
    const move = { ...game[i].last, prev: game[i - 1].pos };
    const before = evals.get(fens[i - 1]), after = evals.get(fens[i]);
    const { id, loss } = classify({ prev: move.prev, cur: game[i].pos, move, before, after, prevLoss, recapture: game[i - 1].last?.to === move.to });
    out[move.color].losses.push(loss);
    out[move.color].counts[id] = (out[move.color].counts[id] || 0) + 1;
    prevLoss = Math.max(0, winChance(before[0]) + winChance(after[0]) - 1);
  }
  for (const color of 'wb') out[color].accuracy = out[color].losses.length ? accuracy(out[color].losses).toFixed(1) : '–';
  return out;
}

function showAccuracy(board) {
  const rect = board.getBoundingClientRect();
  if (game.length < 2) return setCard(rect, 'Review: ' + problem);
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
  if (todo >= 0) return setCard(rect, `Analysing game… ${Math.floor((fens.filter(f => evals.has(f)).length / fens.length) * 100)}%`);
  if (overviewFor !== listText) { overview = rateGame(fens); overviewFor = listText; }
  setCard(rect, overview, board.classList.contains('flipped'));
}

// One card above the board: accuracy and the number of moves per category, for both players.
function setCard(rect, data, flipped) {
  card ??= el('div', 'position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;padding:6px 12px;border-radius:10px;background:#1f1e1b;color:#fff;font:600 13px/20px system-ui,sans-serif;font-variant-numeric:tabular-nums');
  card.className = 'zb-card';
  const sig = typeof data === 'string' ? data : JSON.stringify([data, flipped]);
  if (sig !== cardSig) {
    cardSig = sig;
    const row = color => {
      const chips = STYLE_ORDER.filter(id => data[color].counts[id]).map(id => {
        const chip = el('span', 'display:inline-flex;align-items:center;gap:3px',
          el('span', 'display:block;width:17px;height:17px', makeIcon(id)), String(data[color].counts[id]));
        chip.setAttribute('role', 'img');
        chip.setAttribute('aria-label', `${data[color].counts[id]} ${STYLE[id][2]}`);
        chip.title = STYLE[id][2];
        return chip;
      });
      return el('div', 'display:flex;align-items:center;gap:10px;flex-wrap:wrap',
        el('span', 'width:44px;color:#b8b6b2', color === 'w' ? 'White' : 'Black'),
        el('span', 'width:46px;font-size:15px', data[color].accuracy),
        el('span', 'display:flex;gap:9px;flex-wrap:wrap', ...chips));
    };
    card.replaceChildren(...(typeof data === 'string' ? [data] : (flipped ? ['w', 'b'] : ['b', 'w']).map(row)));
  }
  card.style.left = rect.left + 'px';
  card.style.width = rect.width + 'px';
  if (!card.isConnected) document.body.append(card);
  card.style.top = Math.max(2, rect.top - card.offsetHeight - 6) + 'px';
}
const STYLE_ORDER = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'];

// ---- Coach panel: verdict, roast, deep analysis, practice against the engine ----
const LEVELS = { Easy: [2, 300], Medium: [8, 500], Hard: [15, 800], Max: [20, 1000] };
const coach = { on: false, user: 'w', level: 'Medium', thinking: false, tried: null, note: '' };
const deep = new Map(); // position key -> {id, out} or 'running'
let panel, panelSig = '', panelOpen = true;

let lastMove, headBtn;
function showPanel(board, pos, k, move) {
  lastMove = move;
  placeCoachButton();
  // While practising, the panel talks about your moves; the engine's replies only get a badge.
  const mine = move && (!coach.on || move.color === coach.user);
  const result = mine && results.get(k);
  const d = deep.get(k);
  const out = result?.id && result.a && result.b
    ? say({ prev: move.prev, cur: pos, move, before: result.a, after: result.b, id: result.id }) : null;
  const sig = JSON.stringify([panelOpen, out, d === 'running' ? 'running' : d?.out, coach.on, coach.level, coach.note, !!mine && !result]);
  if (!panel) {
    panel = el('div', 'position:fixed;z-index:2147483647;right:12px;bottom:12px;width:320px;box-sizing:border-box;border-radius:12px;background:#1f1e1b;color:#fff;font:14px/20px system-ui,sans-serif;box-shadow:0 4px 18px #0008');
  }
  panel.className = 'zb-panel';
  if (sig !== panelSig) {
    panelSig = sig;
    const button = (label, onClick, extraCss = '') => {
      const b = el('button', 'cursor:pointer;border:0;border-radius:8px;padding:6px 12px;min-height:32px;font:600 13px system-ui,sans-serif;background:#81b64c;color:#10130c;' + extraCss, label);
      b.addEventListener('click', onClick);
      return b;
    };
    const head = el('div', 'display:flex;align-items:center;justify-content:space-between;padding:8px 12px;font-weight:700;cursor:pointer', 'Coach', panelOpen ? '–' : '+');
    head.addEventListener('click', () => { panelOpen = !panelOpen; panelSig = ''; schedule(); });
    head.setAttribute('role', 'button');
    head.setAttribute('aria-expanded', String(panelOpen));
    const body = el('div', 'padding:0 12px 12px;display:flex;flex-direction:column;gap:8px');
    const text = (css, s) => el('div', css, s);
    if (out) {
      body.append(el('div', 'display:flex;align-items:center;gap:8px;font-weight:700',
        el('span', 'display:block;width:22px;height:22px;flex:none', makeIcon(result.id)), out.title));
      body.append(text('font-style:italic;color:#e8e6e1', out.roast));
      if (out.reason) body.append(text('', out.reason));
      if (out.better) body.append(text('color:#b8b6b2', out.better));
    } else body.append(text('color:#b8b6b2', mine ? 'Rating this move…' : move ? 'Engine move.' : 'Step to a move and I will tell you how bad it was.'));
    if (d && d !== 'running') {
      body.append(text('border-top:1px solid #444;padding-top:8px;font-weight:700', `Deep analysis (depth ${DEEP_DEPTH}): ${d.out.title}`));
      if (d.out.reason) body.append(text('', d.out.reason));
      if (d.out.better) body.append(text('color:#b8b6b2', d.out.better));
    }
    const actions = el('div', 'display:flex;gap:8px;flex-wrap:wrap;align-items:center');
    if (result?.id) actions.append(button(d === 'running' ? 'Thinking hard…' : 'Deep analysis', () => deepAnalyse(pos, k, move), d === 'running' ? 'opacity:.6' : ''));
    actions.append(button(coach.on ? 'Stop coach' : 'Play coach', () => { setCoach(!coach.on, move); }, coach.on ? 'background:#d9352b;color:#fff' : ''));
    const level = el('select', 'min-height:32px;border-radius:8px;border:1px solid #555;background:#2b2a27;color:#fff;font:13px system-ui,sans-serif;padding:0 6px');
    level.setAttribute('aria-label', 'Coach strength');
    for (const name in LEVELS) { const o = el('option', '', name); o.value = name; o.selected = name === coach.level; level.append(o); }
    level.addEventListener('change', () => { coach.level = level.value; panelSig = ''; });
    actions.append(level);
    body.append(actions);
    if (coach.on) body.append(text('color:#b8b6b2', coach.note || `You play ${coach.user === 'w' ? 'White' : 'Black'}. Make a move on the board.`));
    panel.replaceChildren(head, ...(panelOpen ? [body] : []));
  }
  if (!panel.isConnected) document.body.append(panel);
}

// A odd position must never break the panel: fall back to the bare verdict.
const say = d => { try { return explain(d); } catch { return { title: LABEL[d.id], roast: '', reason: '', better: '' }; } };
// Play coach also sits in chess.com's review header, right after the heart (found as: the element just before the "Game Review" title).
function placeCoachButton() {
  // The heart is chess.com's favourites button; if they rename it, fall back to the element just before the "Game Review" title.
  let heart = document.querySelector('.cc-sidebar-header-header-start button[aria-label*="Favorites"]');
  if (!heart) {
    const own = e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    let branch = [...document.querySelectorAll('div,span,h1,h2,h3,a')].find(e => own(e) === 'Game Review');
    while (branch?.parentElement && branch.parentElement.children.length < 3) branch = branch.parentElement;
    heart = branch?.previousElementSibling;
  }
  if (!heart) return headBtn?.remove();
  if (!headBtn) {
    headBtn = el('button', 'cursor:pointer;border:0;border-radius:8px;padding:0 8px;height:28px;margin:0 4px;font:700 12px system-ui,sans-serif;background:#81b64c;color:#10130c;white-space:nowrap;flex:none');
    headBtn.addEventListener('click', e => { e.stopPropagation(); setCoach(!coach.on, lastMove); });
  }
  const label = coach.on ? 'Stop coach' : 'Play coach';
  if (headBtn.textContent !== label) headBtn.textContent = label;
  if (headBtn.previousElementSibling !== heart) heart.after(headBtn);
}

const DEEP_DEPTH = 22;
async function deepAnalyse(pos, k, move) {
  if (deep.get(k) === 'running') return;
  deep.set(k, 'running');
  panelSig = '';
  try {
    startEngine();
    const turnAfter = other(move.color);
    const before = await engine.analyse(toFen(move.prev, move.color, moves.get(move.prevKey)), DEEP_DEPTH, 120000);
    const after = before[0] && await engine.analyse(toFen(pos, turnAfter, move), DEEP_DEPTH, 120000);
    if (!after?.[0]) return deep.delete(k); // engine gave up, the button works again
    const { id } = classify({ prev: move.prev, cur: pos, move, before, after, prevLoss: results.get(move.prevKey)?.loss, recapture: moves.get(move.prevKey)?.to === move.to });
    deep.set(k, { id, out: say({ prev: move.prev, cur: pos, move, before, after, id }) });
  } catch { deep.delete(k); }
  panelSig = '';
  schedule();
}

function setCoach(on, move) {
  coach.on = on;
  coach.user = move ? other(move.color) : 'w'; // you play the side to move now
  coach.tried = null;
  coach.note = '';
  panelSig = '';
  placeCoachButton();
  schedule();
}

// Clicks a square on chess.com's board the way a mouse would.
function clickSquare(board, square) {
  const r = board.getBoundingClientRect();
  const flipped = board.classList.contains('flipped');
  const col = flipped ? 8 - square[0] : square[0] - 1;
  const row = flipped ? square[1] - 1 : 8 - square[1];
  const x = r.left + (col + 0.5) * r.width / 8, y = r.top + (row + 0.5) * r.height / 8;
  const target = document.elementFromPoint(x, y);
  if (!target) return;
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    const init = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type.endsWith('up') || type === 'click' ? 0 : 1 };
    target.dispatchEvent(type.startsWith('pointer') ? new PointerEvent(type, init) : new MouseEvent(type, init));
  }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function playOnBoard(board, uci) {
  panel.style.pointerEvents = 'none'; // a panel over the board must not eat the clicks
  const sq = i => (uci.charCodeAt(i) - 96) + uci[i + 1];
  clickSquare(board, sq(0));
  await sleep(250);
  clickSquare(board, sq(2));
  if (uci[4]) { // promotion: pick the piece in chess.com's chooser
    await sleep(350);
    const choice = [...document.querySelectorAll('[class*="promotion"] [class*="piece"], [class*="promotion"] .piece')]
      .find(e => new RegExp('\\b[wb]' + uci[4] + '\\b').test(e.className));
    choice?.click();
  }
  panel.style.pointerEvents = '';
}

// The engine answers when it is not your turn.
function coachStep(board, pos, k, move) {
  if (!coach.on || coach.thinking || coach.tried === k) return;
  const turn = move ? other(move.color) : 'w';
  if (turn === coach.user) return;
  if (!validPosition(pos, turn)) { coach.note = 'Cannot read this position.'; panelSig = ''; return; }
  coach.thinking = true;
  coach.tried = k;
  const [skill, ms] = LEVELS[coach.level];
  startEngine();
  engine.move(toFen(pos, turn, move), skill, ms)
    .then(async uci => {
      if (!coach.on || current !== k) return;
      if (!uci) { coach.tried = null; return; } // engine died, retried once it restarts
      if (uci === '(none)') { coach.note = 'Game over.'; panelSig = ''; return; }
      await playOnBoard(board, uci);
    })
    .finally(() => { coach.thinking = false; schedule(); });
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
  results.set(k, { ...classify({
    prev: move.prev, cur: pos, move, before: a, after: b,
    prevLoss,
    recapture: before?.to === move.to,
  }), a, b });
}

function tick() {
  const board = document.querySelector('wc-chess-board');
  if (!allowed() || !board) { card?.remove(); panel?.remove(); headBtn?.remove(); return badge?.remove(); }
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
  showPanel(board, pos, k, move);
  coachStep(board, pos, k, move);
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
