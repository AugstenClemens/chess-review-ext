// Relays UCI text between the chess.com content script and the Stockfish worker.
const PAGE = 'https://www.chess.com';
const worker = new Worker('engine/stockfish-19-lite-single.js');
worker.onmessage = e => parent.postMessage(e.data, PAGE);
addEventListener('message', e => {
  if (e.origin === PAGE && e.source === parent && typeof e.data === 'string') worker.postMessage(e.data);
});
parent.postMessage('ready', PAGE); // the worker queues commands until the wasm has loaded
