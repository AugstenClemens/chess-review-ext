// node test.js  (move detection, FEN, and classification against the real Stockfish)
const assert = require('assert');
const { spawn } = require('child_process');
const C = require('./core.js');

const s = a => `${a.charCodeAt(0) - 96}${a[1]}`;
const play = (pos, uci) => C.applyMove(pos, s(uci), s(uci.slice(2)), uci[4]);

function game(moves) {
  let prev = C.START, last, cur = C.START;
  const list = moves.split(' ');
  list.forEach((uci, i) => {
    prev = cur;
    cur = play(prev, uci);
    const move = C.detectMove(prev, cur, [s(uci), s(uci.slice(2))]);
    assert(move, 'not detected: ' + uci);
    move.before = last;
    last = move;
  });
  return { prev, cur, move: last };
}

// detection: castling, en passant, promotion, and no match when stepping backwards
game('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1');
game('e2e4 a7a6 e4e5 d7d5 e5d6');
game('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6 b7a8q');
assert.strictEqual(C.detectMove(play(C.START, 'e2e4'), C.START, [s('e2'), s('e4')]), null);
assert.strictEqual(C.toFen(C.START, 'w'), 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
assert(C.toFen(play(C.START, 'e2e4'), 'b', { from: s('e2'), to: s('e4') }).includes(' b KQkq e3 '));

const GAME = 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Bc5 O-O Nf6 Re1 O-O d3 b5 Bb3 Bb7 a4 Nd4 Nxd4 Bxd4 c3 Bb6 Bg5 h6 Bxf6 Qxf6 Nd2 Qxf2+ Kh1 Kh8 Rf1 Qh4 Nf3 Qe7 d4 exd4 cxd4 Qxe4 Re1 Qg6 axb5 axb5 Rxa8 Rxa8 Bc2 Qc6 Be4 d5 Ne5 Qf6 Bc2 Re8 Ng6+ fxg6 Rxe8+ Kh7 Rb8 Bc6 Qb1 h5 b4 Bxd4 Qd1 Qf7 Qxh5#';
let board = C.START;
GAME.split(' ').forEach((san, i) => {
  const move = C.sanMove(board, san, i % 2 ? 'b' : 'w');
  assert(move, `unreadable move ${i + 1}: ${san}`);
  board = C.applyMove(board, move.from, move.to, move.promo);
});
assert.strictEqual(board[s('h5')], 'wq');

// accuracy: perfect play is 100, a blunder pulls it down
assert(C.accuracy([0, 0, 0]) > 99.9);
assert(C.accuracy([0, 0, 0.5]) < 60 && C.accuracy([0.02, 0.02]) > 85);

// promotions, in every shape the move list might hand us
const beforePromotion = game('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 b8c6').cur;
for (const [san, piece] of [['bxa8=Q', 'q'], ['bxa8=', 'q'], ['bxa8', 'q'], ['bxa8=♘', 'n'], ['Nbxa8=', 'n'], ['bxa8(R)+', 'r']]) {
  assert.strictEqual(C.sanMove(beforePromotion, san, 'w')?.promo, piece, san);
}
assert.strictEqual(C.sanMove(C.START, 'Nf3', 'w').promo, '');

// explanations: checked against the real engine below, see explainCases()

// positions Stockfish would crash on are rejected
assert(C.validPosition(C.START, 'w'));
assert(!C.validPosition({ 51: 'wk', 58: 'bk', 57: 'wq' }, 'w')); // black king can be taken
assert(!C.validPosition({ 51: 'wk', 58: 'bk', 81: 'wp' }, 'w')); // pawn on the first rank

// an engine that never answers must not hang the caller
let died = false;
C.createEngine(() => {}, 1, () => (died = true), 50).analyse('x').then(lines => assert(died && !lines.length));

const proc = spawn(process.execPath, [__dirname + '/engine/stockfish-19-lite-single.js']);
const engine = C.createEngine(cmd => proc.stdin.write(cmd + '\n'));
require('readline').createInterface({ input: proc.stdout }).on('line', line => engine.onLine(line));

async function rate(moves, expected) {
  const { prev, cur, move } = game(moves);
  const before = await engine.analyse(C.toFen(prev, move.color, move.before));
  const after = await engine.analyse(C.toFen(cur, C.other(move.color), move));
  const { id } = C.classify({ prev, cur, move, before, after });
  console.log(id.padEnd(11), moves, `(best ${before[0].move})`);
  assert(expected.includes(id), `expected ${expected}, got ${id}`);
}

(async () => {
  await rate('e2e4', ['book']);
  await rate('f2f3 e7e5 g2g4', ['blunder']);
  await rate('f2f3 e7e5 g2g4 d8h4', ['best', 'great', 'forced']); // checkmate
  await rate('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6', ['blunder']); // allows Qxf7#
  await rate('e2e4 e7e5 g1f3 b8c6 f3g5', ['inaccuracy', 'mistake', 'blunder']);
  // Legal's mate: Nxe5 offers the queen
  await rate('e2e4 e7e5 g1f3 d7d6 f1c4 c8g4 b1c3 g7g6 f3e5', ['brilliant']);
  // mate with the queen "en prise" is not a sacrifice: nothing can be taken after mate
  const mate = GAME.split(' ');
  let p = C.START, prev, move;
  mate.forEach((san, i) => { move = C.sanMove(p, san, i % 2 ? 'b' : 'w'); prev = p; p = C.applyMove(p, move.from, move.to, move.promo); });
  const verdict = C.classify({ prev, cur: p, move, before: await engine.analyse(C.toFen(prev, 'w')), after: await engine.analyse(C.toFen(p, 'b')) });
  console.log(verdict.id.padEnd(11), 'Qxh5#');
  assert(['best', 'great'].includes(verdict.id), 'got ' + verdict.id);
  // coach move is legal-looking, and analysis afterwards still has two lines
  const reply = await engine.move(C.toFen(C.START, 'w', null), 3, 200);
  assert(/^[a-h][1-8][a-h][1-8]/.test(reply), 'coach move: ' + reply);
  assert.strictEqual((await engine.analyse(C.toFen(C.START, 'w', null), 8)).length, 2);
  // explanations from real engine lines
  const E = require('./explain.js');
  async function explainCase(moves, expectId, expectText) {
    const { prev, cur, move } = game(moves);
    const before = await engine.analyse(C.toFen(prev, move.color, move.before));
    const after = await engine.analyse(C.toFen(cur, C.other(move.color), move));
    const { id } = C.classify({ prev, cur, move, before, after });
    const out = E.explain({ prev, cur, move, before, after, id });
    console.log(id.padEnd(11), out.title, '|', out.reason, '|', out.better);
    assert.strictEqual(id, expectId);
    assert(out.roast && out.title, 'no text');
    if (expectText) assert(out.reason.toLowerCase().includes(expectText) || out.better.toLowerCase().includes(expectText), 'expected "' + expectText + '"');
  }
  await explainCase('f2f3 e7e5 g2g4', 'blunder', 'mate in 1');
  await explainCase('f2f3 e7e5 g2g4 a7a6', 'blunder', 'had mate in 1');
  await explainCase('e2e4 e7e5 g1f3 b8c6 f3e5', 'blunder', 'knight');
  await explainCase('e2e4', 'book');
  console.log('OK');
  proc.kill();
})().catch(e => { console.error(e.message); proc.kill(); process.exit(1); });
