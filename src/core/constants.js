// Static data: chord shape templates, tones, section colours, stroke presets.

export let TONES, TONE_ORDER, SECTION_COLORS, T, TEMPLATES, canon, PRESETS;

export function autoColor(label) {
  if (/인트로|간주|아웃트로|intro|outro|inter/i.test(label)) return '#C2410C';
  if (/프리|pre/i.test(label)) return '#15803D';
  if (/코러스|후렴|chorus/i.test(label)) return '#1D4ED8';
  if (/브릿지|bridge/i.test(label)) return '#A21CAF';
  return '#222222';
}

/** Runs once at start-up, in the same order the original single file ran its top-level code. */
export function init() {
  TONES = {
    '': {
      name: '기본',
      bg: 'transparent',
      fg: '#1A1A1A',
      dot: '#FFFFFF',
      sw: '#FFFFFF'
    },
    mint: {
      name: '민트',
      bg: '#C9F0EA',
      fg: '#0B544C',
      dot: '#C9F0EA',
      sw: '#C9F0EA'
    },
    pink: {
      name: '분홍',
      bg: '#FFD9E6',
      fg: '#8E1545',
      dot: '#FFD9E6',
      sw: '#FFD9E6'
    }
  };
  TONE_ORDER = ['', 'mint', 'pink'];
  SECTION_COLORS = [{
    k: '#222222',
    name: '기본'
  }, {
    k: '#C2410C',
    name: '주황'
  }, {
    k: '#1D4ED8',
    name: '파랑'
  }, {
    k: '#A21CAF',
    name: '보라'
  }, {
    k: '#15803D',
    name: '초록'
  }];
  T = (f, g, base, barre) => ({
    f,
    g,
    base: base || 1,
    barre: barre || null
  });
  TEMPLATES = {
    'A': T('x02220', '001230'),
    'Am': T('x02210', '002310'),
    'A7': T('x02020', '002030'),
    'Am7': T('x02010', '002010'),
    'Aadd2': T('x02200', '002300'),
    'Asus4': T('x02230', '001240'),
    'B7': T('x21202', '021304'),
    'Bm': T('x13321', '013421', 2, [1, 1, 5]),
    'Bm7': T('x13121', '013121', 2, [1, 1, 5]),
    'C': T('x32010', '032010'),
    'C7': T('x32310', '032410'),
    'Cmaj7': T('x32000', '032000'),
    'Cadd9': T('x32033', '021034'),
    'D': T('xx0232', '000132'),
    'Dm': T('xx0231', '000231'),
    'D7': T('xx0212', '000213'),
    'Dsus4': T('xx0233', '000134'),
    'Dm7': T('xx0211', '000211'),
    'E': T('022100', '023100'),
    'Em': T('022000', '023000'),
    'E7': T('020100', '020100'),
    'Em7': T('022030', '023040'),
    'F': T('133211', '134211', 1, [1, 0, 5]),
    'Fmaj7': T('xx3210', '003210'),
    'F#m': T('133111', '134111', 2, [1, 0, 5]),
    'G': T('320003', '210003'),
    'G7': T('320001', '320001'),
    'Gsus4': T('330013', '230014'),
    'Fsus2': T('xx3011', '003011'),
    'Dsus2': T('xx0230', '000130'),
    'Asus2': T('x02200', '001200'),
    'Csus2': T('x30033', '020034'),
    'G/B': T('x20003', '010003'),
    'A/C#': T('x42220', '041110'),
    'Dm/F': T('xx3231', '003241'),
    'C/E': T('032010', '032010'),
    'C/G': T('332010', '432010'),
    'D/F#': T('200232', '000132'),
    'Am/G': T('3x2210', '402310'),
    'F/C': T('x33211', '034211'),
    'Em/D': T('xx0000', '000000'),
    'G/D': T('xx0003', '000003'),
    'Am/C': T('x32210', '032410'),
    'E/G#': T('4x2100', '402100')
  };
  canon = n => n.replace(/^([A-G][#b]?)(M7|Maj7|△7|Δ7)/, '$1maj7').replace(/^([A-G][#b]?)min(?!or)/, '$1m');
  PRESETS = [{
    label: '발라드',
    v: '↓-↓↑-↑↓↑'
  }, {
    label: '8비트',
    v: '↓↓↓↑↓↓↓↑'
  }, {
    label: '셔플',
    v: '↓-↑↓-↑↓↑'
  }, {
    label: '한 번',
    v: '↓---'
  }, {
    label: '아르페지오',
    v: '5-321, 5-321'
  }];
}
