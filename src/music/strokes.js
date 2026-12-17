// Stroke cells (↓↑x), beat labels, typing helpers.

export let SLOT_NS, beatStep, SLOT_CYCLE;

export function strokeSlots(top, n) {
  const t = String(top || '').replace(/[\s|]/g, '');
  if (!/^[↓↑x\-·]*$/.test(t) || t.length > 16) return null;
  n = n || 8;
  if (t.length > n) n = SLOT_NS.find(k => k >= t.length) || 16;
  const a = t.split('').map(c => c === '·' ? '-' : c);
  while (a.length < n) a.push('-');
  return a;
}
// how many stroke cells this bar has (m.n, default 8; grows if the marks need more)

// how many stroke cells this bar has (m.n, default 8; grows if the marks need more)
export function slotN(m) {
  if (!m) return 8;
  const t = String(m.top || '').replace(/[\s|]/g, '');
  let n = m.n || 8;
  if (/^[↓↑x\-·]*$/.test(t) && t.length > n) n = SLOT_NS.find(k => k >= t.length) || 16;
  return n;
}

export function beatLabels(n) {
  if (n === 4) return ['1', '2', '3', '4'];
  if (n === 6) return ['1', '·', '·', '2', '·', '·'];
  if (n === 12) return [1, 2, 3, 4].flatMap(b => [String(b), '&', 'a']);
  if (n === 16) return [1, 2, 3, 4].flatMap(b => [String(b), 'e', '&', 'a']);
  if (n === 8) return [1, 2, 3, 4].flatMap(b => [String(b), '&']);
  return Array.from({
    length: n
  }, (x, i) => String(i + 1));
}

export function slotsToTop(a) {
  const s = a.join('').replace(/-+$/, '');
  return s;
}
// typing helper: "dudu" -> "↓↑↓↑" while the text is only stroke letters

// typing helper: "dudu" -> "↓↑↓↑" while the text is only stroke letters
export function strokeType(v) {
  if (/^[dDuUxX\-↓↑\s|·]*$/.test(v)) return v.replace(/[dD]/g, '↓').replace(/[uU]/g, '↑').replace(/X/g, 'x');
  return v;
}

/* ---------------- arpeggio root string ---------------- */

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  SLOT_NS = [4, 6, 8, 12, 16];
  beatStep = n => n === 6 ? 3 : n % 4 === 0 ? n / 4 : n;
  SLOT_CYCLE = {
    '-': '↓',
    '↓': '↑',
    '↑': 'x',
    'x': '-'
  };
}
