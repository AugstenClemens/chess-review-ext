// Shared by the chess.com content script and the review page: category look and small DOM helpers.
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
const STYLE_ORDER = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'];
