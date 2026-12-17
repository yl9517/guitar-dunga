// One-off migration tool (needs the @babel/* devDependencies). Splits the single-file artifact (ChordMaker 편집기) into a Vite project with role-based modules.
// Behaviour-preserving: every top-level statement keeps its original order (each module's init()
// runs in file order), mutable top-level `let` state moves onto one shared object `S`, and
// cross-module references become imports. Run: node split.mjs <original.html> <out-dir>
import fs from 'node:fs';
import path from 'node:path';
import { parse } from '@babel/parser';
import traverseMod from '@babel/traverse';
import generateMod from '@babel/generator';
import * as t from '@babel/types';

const traverse = traverseMod.default || traverseMod;
const generate = generateMod.default || generateMod;

const [, , SRC, OUT] = process.argv;
const html = fs.readFileSync(SRC, 'utf8');
const lines = html.split('\n');

/* ---------- 1. pieces of the page ---------- */
const lineOf = (re, from = 0) => { for (let i = from; i < lines.length; i++) if (re.test(lines[i])) return i; return -1; };
const styleOpen = lineOf(/^<style>\s*$/);
const styleClose = lineOf(/^<\/style>\s*$/, styleOpen + 1);
const scriptOpen = lineOf(/^<script>\s*$/);
const scriptClose = lineOf(/^<\/script>\s*$/, scriptOpen + 1);
const headLinks = lines.slice(1, styleOpen).filter((l) => /<(link|meta|title)/.test(l));
const css = lines.slice(styleOpen + 1, styleClose);
const bodyStart = styleClose + 1;
const bodyEnd = lineOf(/<script src=/, bodyStart);
const bodyHtml = lines.slice(bodyStart, bodyEnd).join('\n').trim();

/* CSS: split at the section comments; everything added after the original sheet rules is "features" */
const cssCut = (re) => css.findIndex((l) => re.test(l));
const cTop = cssCut(/^\/\* -+ top bar/);
const cBench = cssCut(/^\/\* -+ workbench/);
const cHome = cssCut(/^\/\* -+ home/);
const cSheet = cssCut(/^\/\* -+ the sheet/);
const cFeat = cssCut(/^\.sr-lyric\.v2 \{/);
const cssFiles = {
  'base.css': css.slice(0, cTop),
  'topbar.css': css.slice(cTop, cBench),
  'workbench.css': css.slice(cBench, cHome),
  'home.css': css.slice(cHome, cSheet),
  'sheet.css': css.slice(cSheet, cFeat),
  'features.css': ['/* Rules added feature by feature (strokes per chord, finger TAB, lyric cells, practice mode, …).',
    '   Later rules here intentionally override the base sheet/workbench rules above. */', ...css.slice(cFeat)]
};

/* ---------- 2. the script: which section goes to which module ---------- */
const jsText = lines.slice(scriptOpen + 1, scriptClose).join('\n');
const jsLine0 = scriptOpen + 2; // 1-based line of first js line in the html
const SECTIONS = [
  [/constants/, 'core/constants'],
  [/^helpers$/, 'core/helpers'],
  [/key change/, 'music/transpose'],
  [/^state$/, 'app/store'],
  [/chord diagram/, 'render/diagram'],
  [/song queries/, 'model/queries'],
  [/^strokes$/, 'music/strokes'],
  [/arpeggio root/, 'music/arpeggio'],
  [/selection & stamping/, 'editor/selection'],
  [/inline typing/, 'editor/typing'],
  [/sheet rendering/, 'render/sheet'],
  [/side panel/, 'panel/panel'],
  [/^mutations$/, 'editor/mutations'],
  [/sheet events/, 'editor/sheet-events'],
  [/section picker/, 'editor/section-picker'],
  [/coloured memo/, 'editor/rich-text'],
  [/keyboard on the sheet/, 'editor/keyboard'],
  [/panel events/, 'panel/panel-events'],
  [/^global$/, 'app/ui'],
  [/persistence/, 'storage/persistence'],
  [/bulk text/, 'lyrics/lyric-editor'],
  [/views/, 'app/library'],
  [/export/, 'export/export'],
  [/^boot$/, 'app/boot']
];
const jsLines = jsText.split('\n');
const marks = []; // {line (1-based within js), mod}
jsLines.forEach((l, i) => {
  const m = /^\s*\/\* -{3,} (.+?) -{3,}/.exec(l);
  if (!m) return;
  const name = m[1].replace(/:.*$/, '').trim();
  const hit = SECTIONS.find(([re]) => re.test(name));
  if (!hit) throw new Error('unmapped section: ' + name);
  marks.push({ line: i + 1, mod: hit[1] });
});
const modOfLine = (ln) => { let mod = null; for (const m of marks) { if (m.line <= ln) mod = m.mod; } return mod; };

/* ---------- 3. parse & analyse ---------- */
const ast = parse(jsText, { sourceType: 'script', ranges: true });
let fnPath = null;
traverse(ast, { FunctionExpression(p) { if (!fnPath) { fnPath = p; p.stop(); } } });
const scope = fnPath.scope;
const bodyPaths = fnPath.get('body.body');

const bindings = Object.values(scope.bindings);
const STATE = new Set(bindings.filter((b) => b.kind === 'let').map((b) => b.identifier.name));
const CONSTS = new Set(bindings.filter((b) => b.kind === 'const').map((b) => b.identifier.name));
const FUNCS = new Set(bindings.filter((b) => b.kind === 'hoisted').map((b) => b.identifier.name));
const other = bindings.filter((b) => !['let', 'const', 'hoisted'].includes(b.kind));
if (other.length) throw new Error('unexpected binding kinds: ' + other.map((b) => b.kind + ':' + b.identifier.name));
for (const reserved of ['S', 'init']) if (scope.bindings[reserved]) throw new Error('name clash: ' + reserved);

const homeOf = {}; // binding name -> module
for (const b of bindings) homeOf[b.identifier.name] = modOfLine(b.identifier.loc.start.line);

/* uses: module -> Set(names defined elsewhere) */
const uses = {};
const addUse = (mod, name) => { if (homeOf[name] !== mod) (uses[mod] = uses[mod] || new Set()).add(name); };

/* rewrite references to state lets as S.name, record cross-module uses */
const isRefPosition = (p) => {
  const par = p.parent;
  if ((t.isMemberExpression(par) || t.isOptionalMemberExpression(par)) && par.property === p.node && !par.computed) return false;
  if ((t.isObjectProperty(par) || t.isObjectMethod(par)) && par.key === p.node && !par.computed && !par.shorthand) return false;
  if (t.isLabeledStatement(par) || t.isBreakStatement(par) || t.isContinueStatement(par)) return false;
  return true;
};
traverse(ast, {
  Identifier(p) {
    const name = p.node.name;
    const b = p.scope.getBinding(name);
    if (!b || b.scope !== scope) return;
    if (!isRefPosition(p)) return;
    const mod = modOfLine(p.node.loc ? p.node.loc.start.line : 0);
    if (p.node === b.identifier) return; // the declaration itself
    if (STATE.has(name)) {
      const par = p.parent;
      if (t.isObjectProperty(par) && par.shorthand && par.value === p.node) par.shorthand = false;
      p.replaceWith(t.memberExpression(t.identifier('S'), t.identifier(name)));
      p.skip();
      if (mod) (uses[mod] = uses[mod] || new Set()).add('S');
      return;
    }
    if (mod) addUse(mod, name);
  }
});

/* ---------- 4. emit modules ---------- */
const modules = {}; // mod -> {decls: [], fns: [], init: []}
const ensure = (m) => (modules[m] = modules[m] || { lets: [], fns: [], init: [] });
for (const sp of bodyPaths) {
  const node = sp.node;
  if (t.isExpressionStatement(node) && t.isStringLiteral(node.expression) && node.expression.value === 'use strict') continue;
  if (t.isExpressionStatement(node) && t.isDirective && false) continue;
  const mod = modOfLine(node.loc.start.line);
  if (!mod) throw new Error('statement before first section at line ' + node.loc.start.line);
  const M = ensure(mod);
  if (t.isFunctionDeclaration(node)) { M.fns.push(node); continue; }
  if (t.isVariableDeclaration(node)) {
    for (const d of node.declarations) {
      if (!t.isIdentifier(d.id)) throw new Error('pattern declaration at top level, line ' + node.loc.start.line);
      const name = d.id.name;
      const target = STATE.has(name) ? t.memberExpression(t.identifier('S'), t.identifier(name)) : t.identifier(name);
      if (!STATE.has(name)) M.lets.push(name);
      M.init.push(t.expressionStatement(t.assignmentExpression('=', target, d.init || t.identifier('undefined'))));
    }
    continue;
  }
  M.init.push(node);
}

const order = [...new Set(marks.map((m) => m.mod))];
const rel = (from, to) => { let r = path.relative(path.dirname(from), to); if (!r.startsWith('.')) r = './' + r; return r + '.js'; };
const HEADERS = {
  'core/constants': 'Static data: chord shape templates, tones, section colours, stroke presets.',
  'core/helpers': 'Small DOM/string helpers and chord-shape generation (templates → voicings, barre shapes).',
  'music/transpose': 'Key change (반음 ±, 원키), capo moves and easy (non-barre) shapes.',
  'app/store': 'App state initial values, editor options, undo/redo history.',
  'render/diagram': 'Chord diagram SVG.',
  'model/queries': 'Read helpers over the song: rows, palette, voicing variants, chord tokens.',
  'music/strokes': 'Stroke cells (↓↑x), beat labels, typing helpers.',
  'music/arpeggio': 'Arpeggio root strings, per-chord stroke parts, finger TAB frets, stroke mode conversion.',
  'editor/selection': 'Selecting bars, ranges, stamping chords, rows: copy/paste/delete.',
  'editor/typing': 'Typing chords / strokes directly on the sheet.',
  'render/sheet': 'Sheet layout: lines, bars, lyrics, pagination, auto-fit of text.',
  'panel/panel': 'Bottom edit panel: 코드 / 주법 tabs, 곡 정보 tab (HTML builders).',
  'editor/mutations': 'Song mutations shared by panel and sheet (palette, voicings).',
  'editor/sheet-events': 'Pointer/keyboard/input events on the sheet.',
  'editor/section-picker': 'Section name dropdown (copy a section into an empty line).',
  'editor/rich-text': 'Coloured memo and lyric text (colour toolbar).',
  'editor/keyboard': 'Global keyboard shortcuts.',
  'panel/panel-events': 'Click/input/change handlers of the edit panel.',
  'app/ui': 'Shell UI: toasts, help dialog, add-line button, header buttons, practice mode.',
  'storage/persistence': 'Saving and loading songs (adapter: claude.ai db or localStorage).',
  'lyrics/lyric-editor': 'Lyric editor dialog (cells per line, colours) and text import/export format.',
  'app/library': 'Home: song library, search, favourites, done/wip.',
  'export/export': 'PDF / JPG / PNG export.',
  'app/boot': 'Start-up: connect storage, load the list, open the right view.'
};
fs.mkdirSync(OUT, { recursive: true });
const written = [];
for (const mod of order) {
  const M = modules[mod];
  const file = path.join('src', mod);
  const imports = {};
  for (const name of uses[mod] || []) {
    if (name === 'S') { (imports['app/state'] = imports['app/state'] || new Set()).add('S'); continue; }
    const home = homeOf[name];
    if (!home || home === mod) continue;
    if (STATE.has(name)) continue;
    (imports[home] = imports[home] || new Set()).add(name);
  }
  // function bodies referencing S
  const out = [];
  out.push(`// ${HEADERS[mod] || mod}`);
  for (const [from, names] of Object.entries(imports).sort()) out.push(`import { ${[...names].sort().join(', ')} } from '${rel(file, path.join('src', from))}';`);
  if (M.lets.length) out.push('', `export let ${M.lets.join(', ')};`);
  for (const fn of M.fns) {
    // keep a function's leading comments above the `export` keyword
    const lead = (fn.leadingComments || []).map((c) => (c.type === 'CommentBlock' ? `/*${c.value}*/` : `//${c.value}`).replace(/^\s+/, ''));
    fn.leadingComments = null;
    const code = generate(fn, { retainLines: false, comments: true, jsescOption: { minimal: true } }).code;
    out.push('', ...lead, 'export ' + code);
  }
  if (M.init.length) {
    const block = t.blockStatement(M.init);
    const code = generate(block, { comments: true, jsescOption: { minimal: true } }).code;
    out.push('', '/** Runs once at start-up, in the same order the original single file ran its top-level code. */', 'export function init() ' + code);
  } else {
    out.push('', 'export function init() {}');
  }
  const p = path.join(OUT, file + '.js');
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, out.join('\n') + '\n');
  written.push(mod);
}
fs.mkdirSync(path.join(OUT, 'src/app'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'src/app/state.js'),
  '// One shared, mutable app state object. Every top-level `let` of the old single file lives here\n' +
  '// (song, songs, sel, typing, history, …); app/store.js and each module\'s init() set the initial values.\n' +
  'export const S = {};\n');

/* main.js: css + init in order */
const main = [
  "// Entry point: styles, then every module's init() in the original order.",
  ...Object.keys(cssFiles).map((f) => `import './styles/${f}';`),
  "import './platform/vendor.js';",
  ...written.map((m, i) => `import { init as init${i} } from './${m}.js';`),
  '',
  written.map((m, i) => `init${i}(); // ${m}`).join('\n')
];
fs.writeFileSync(path.join(OUT, 'src/main.js'), main.join('\n') + '\n');

fs.mkdirSync(path.join(OUT, 'src/styles'), { recursive: true });
for (const [f, ls] of Object.entries(cssFiles)) fs.writeFileSync(path.join(OUT, 'src/styles', f), ls.join('\n').trim() + '\n');

fs.writeFileSync(path.join(OUT, 'index.html'), [
  '<!doctype html>',
  '<html lang="ko">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
  ...headLinks.filter((l) => !/claude:/.test(l)).map((l) => l.trim()),
  '</head>',
  '<body>',
  bodyHtml,
  '<script type="module" src="/src/main.js"></script>',
  '</body>',
  '</html>', ''
].join('\n'));

console.log(JSON.stringify({ modules: written.length, state: STATE.size, consts: CONSTS.size, funcs: FUNCS.size }));
