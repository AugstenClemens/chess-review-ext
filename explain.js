// Turns engine lines into a short verdict with a roast. Pure logic, shared with test.js.
// Needs core.js first (applyMove, alg, VALUE, key).
const lib = typeof module !== 'undefined' ? require('./core.js') : { VALUE, applyMove, alg, key };
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

// {m} = the move played, {b} = the engine's move. Picked by position, so a move keeps its roast.
const ROASTS = {
  brilliant: ['A real sacrifice that works. Who are you, and what did you do with the usual player?', '{m}! Okay, that one was actually clever.', '{m} is beautiful. I did not expect to say that today.'],
  great: ['{m} was the only move, and you found it. I am shocked.', 'Only move, and you saw it. Even a stopped clock is right twice a day.', '{m} saved the position. Nobody expected that.'],
  best: ['{m} is exactly what the engine wanted. Suspicious.', 'Best move. Try not to let it go to your head.', 'Top engine move. Did you peek?'],
  excellent: ['{m} is nearly perfect, which is a little scary.', 'Excellent. The engine nods in silence.', 'A solid move, and a boring one.'],
  good: ['{m} is fine, the word people use for moves that are not special.', 'Good enough. Nobody will write a book about it.', '{m} is not wrong, and not especially right either.'],
  book: ['Book move. Copying homework is allowed in the opening.', 'Theory. You remembered it, good for you.', 'Straight from the opening book.'],
  forced: ['Forced. There was nothing to get wrong, so no roast today.', 'Only one legal move. Even you can handle that.'],
  inaccuracy: ['{m} is a small slip. The engine raised one eyebrow.', 'Meh. {m} gives a little away for nothing.', '{m}? There were better options, and you know that now.'],
  mistake: ['{m} is a real mistake. The engine is sighing.', 'Ouch. {m} was not your best idea.', '{m} hurts. You can play on, but it cost you.'],
  miss: ['You had a chance and walked right past it with {m}.', 'The opponent slipped and you did not even notice. {m}?', 'Missed. The gift was sitting right there.'],
  blunder: ['{m}?? That was so bad the engine asked if you were okay.', '{m} is the chess version of walking into a glass door.', 'Congratulations, you found a move that throws the game away.', 'Did the cat walk across your keyboard? That would explain {m}.'],
};

const LABEL = { brilliant: 'Brilliant', great: 'Great move', best: 'Best move', excellent: 'Excellent', good: 'Good', book: 'Book move', forced: 'Forced',
  inaccuracy: 'Inaccuracy', mistake: 'Mistake', miss: 'Miss', blunder: 'Blunder' };

const squaresOf = uci => [(uci.charCodeAt(0) - 96) + uci[1], (uci.charCodeAt(2) - 96) + uci[3]];
const applyUci = (pos, uci) => { const [from, to] = squaresOf(uci); return lib.applyMove(pos, from, to, uci[4] || ''); };
const cap = s => s[0].toUpperCase() + s.slice(1);

// "Knight to f3", "Bishop takes on e5", "Castles".
function describe(pos, uci) {
  const [from, to] = squaresOf(uci);
  const piece = pos[from];
  if (!piece) return uci;
  if (piece[1] === 'k' && Math.abs(to[0] - from[0]) === 2) return 'Castles';
  const takes = pos[to] || (piece[1] === 'p' && from[0] !== to[0]);
  return `${cap(NAME[piece[1]])} ${takes ? 'takes on' : 'to'} ${uci.slice(2, 4)}${uci[4] ? ' and promotes' : ''}`;
}

const material = (pos, color) => Object.values(pos).reduce((sum, p) => sum + (p[0] === color && p[1] !== 'k' ? lib.VALUE[p[1]] : 0), 0);
const balance = (pos, color) => material(pos, color) - material(pos, color === 'w' ? 'b' : 'w');
const sizeWord = n => (n >= 9 ? 'a queen' : n >= 5 ? 'a rook' : n >= 3 ? 'a piece' : 'a pawn');

// Plays the first few moves of a line and returns how much material color gained (or lost, if negative).
function gain(pos, pv, color, plies) {
  let p = pos;
  for (const uci of pv.slice(0, plies)) p = applyUci(p, uci);
  return balance(p, color) - balance(pos, color);
}

// Evaluation as text from the mover's view: sign +1 if lines are from the mover's side, -1 if from the opponent's.
function evalText(line, sign) {
  if (line.mate !== undefined) { const n = Math.abs(line.mate); return sign * line.mate > 0 ? `mate in ${n}` : `getting mated in ${n}`; }
  const v = (sign * line.cp) / 100;
  return (v > 0 ? '+' : '') + v.toFixed(1);
}

// d: {prev, cur, move, before, after, id}. Returns {title, roast, reason, better}.
function explain(d) {
  const { prev, cur, move, before, after, id } = d;
  const played = lib.alg(move.from) + lib.alg(move.to) + move.promo;
  const best = before[0].move;
  const m = describe(prev, played), b = describe(prev, best);
  const seed = [...lib.key(cur)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
  const pool = ROASTS[id];
  const roast = pool[seed % pool.length].replaceAll('{m}', m).replaceAll('{b}', b);
  const result = { title: `${LABEL[id]}: ${m}`, roast, reason: '', better: '' };
  const bad = ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(id);

  if (bad && best !== played) {
    const reply = after[0].pv || [];
    if (before[0].mate > 0 && !(after[0].mate <= 0)) {
      result.reason = `You had mate in ${before[0].mate} with ${b}. You played ${m} instead.`;
    } else if (after[0].mate > 0) {
      result.reason = `This lets them force mate in ${after[0].mate}, starting with ${describe(cur, reply[0])}.`;
    } else {
      const taken = reply[0] && cur[squaresOf(reply[0])[1]];
      const lost = -gain(cur, reply, move.color, 2);
      const won = gain(prev, before[0].pv || [], move.color, 3) - gain(prev, [played, ...reply], move.color, 3);
      if (taken && taken[0] === move.color && lost >= 2) result.reason = `Your ${NAME[taken[1]]} on ${reply[0].slice(2, 4)} just hangs.`;
      else if (won >= 2) result.reason = `${cap(b)} wins ${sizeWord(won)} by force, and ${m} leaves it on the table.`;
      else result.reason = `The engine rates the position ${evalText(before[0], 1)} after ${b}, and only ${evalText(after[0], -1)} after your move.`;
    }
  }
  if (best !== played && id !== 'book' && id !== 'forced') result.better = `Better: ${b} (${evalText(before[0], 1)})`;
  if (id === 'great' && before[1]) result.reason = `Every other move drops to ${evalText(before[1], 1)} or worse.`;
  if (id === 'brilliant') result.reason = `You gave up material and the engine says it works anyway (${evalText(after[0], -1)}).`;
  return result;
}

if (typeof module !== 'undefined') module.exports = { explain, describe, LABEL, ROASTS };
