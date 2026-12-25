// What the first view needs: node tools/first.mjs
// Follows the imports from src/main.js, writes src/core/first.js (sizes for the progress bar) and the <link> lines after the import map of index.html.
// tools/pack.mjs runs it for dist/. Run it by hand after adding a module or changing the data; old sizes only make the bar a little less even.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url'; import { TRAIN, PARTY } from '../src/core/soon.js';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const START = ['src/core/net.js', 'src/main.js', 'src/core/director.js', ...['terrain', 'sky', 'structures', 'stations', 'sites', 'post'].map(n => `src/world/${n}.js`), 'src/world/site_facts.js', 'src/ui/ui.js', 'src/ui/opening.js'];
const DATA = [['public/data/line.json', ['core']], ['public/data/progress.json', ['core']], ['public/data/tiles.json', ['terrain']], ['public/data/build.json', ['line']],
  ...['-1_-1', '0_-1', '-1_0', '0_0'].flatMap(k => [[`public/tiles/7/${k}.webp`, ['terrain', 'sky'], true], [`public/tiles/7/${k}.png`, ['terrain'], true]])];
const kb = f => { const b = fs.readFileSync(path.join(root, f)), n = /\.(webp|png|glb)$/.test(f) ? b.length : zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }).length; return Math.max(.1, +(n / 1000).toFixed(1)); };
export function first() {
  const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), plain = [...page.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]) /* scripts that are not modules */, map = JSON.parse(/<script type="importmap">(.*?)<\/script>/s.exec(page)[1]).imports, code = [], visit = f => { if (code.includes(f)) return; code.push(f); if (f === 'src/core/first.js') return; const t = fs.readFileSync(path.join(root, f), 'utf8');
    for (const [, u] of t.matchAll(/^\s*(?:import|export)\s*(?:[\w*{][^'"`;]*?\sfrom\s*)?['"]([^'"]+)['"]/gm)) { const bare = Object.keys(map).find(k => k === u || (k.endsWith('/') && u.startsWith(k))); visit(bare ? path.normalize(map[bare] + u.slice(bare.length)) : path.normalize(path.join(path.dirname(f), u))); } };
  START.forEach(visit); const big = f => fs.statSync(path.join(root, f)).size, lead = [...code];
  // the files of the steps after the first view (src/core/soon.js) with all they import; a file that is not there yet is left out
  const next = Object.fromEntries(Object.entries({ train: TRAIN, party: PARTY }).map(([k, l]) => { const had = code.length, own = l.filter(f => fs.existsSync(path.join(root, f)) || void console.warn(`soon.js: ${f} is not there`)); own.filter(f => f.endsWith('.js')).forEach(visit); return [k, [...own.filter(f => !f.endsWith('.js')), ...code.slice(had)].map(f => ({ url: f, kb: kb(f), bytes: big(f) }))]; }));
  const list = [...plain, ...lead].filter(f => f !== 'src/core/first.js'), js = `// Written by tools/first.mjs: the files of the first view. kb = size on the wire, bytes = size unpacked, use = the modules that need it\nexport const DATA = [\n${DATA.map(([url, use, keep]) => `  ${JSON.stringify({ url, kb: kb(url), bytes: big(url), use, ...(keep ? { keep } : {}) })},`).join('\n')}\n];\nexport const CODE = {\n${list.map(f => `  ${JSON.stringify(f)}: ${kb(f)},`).join('\n')}\n};\n// What the opening screen loads after that, step by step\nexport const NEXT = {\n${Object.entries(next).map(([k, l]) => `  ${k}: [\n${l.map(d => `    ${JSON.stringify(d)},`).join('\n')}\n  ],`).join('\n')}\n};\n`;
  const order = [...lead].sort((a, b) => big(b) - big(a)); // the long ones first, so that none of them is waited for at the end
  const html = [...plain.map(f => `<link rel="preload" href="${f}" as="script">`), ...order.map(f => `<link rel="modulepreload" href="${f}">`)].join('\n'); // the loading picture is asked for before everything else
  // The data has no <link rel="preload" as="fetch">: net.js asks for it as early, and Safari's engine downloads such files twice
  return { js, html };
}
// The page with these lines after its import map; lines from an earlier run are replaced
export const link = (page, html) => page.replace(/<link rel="(?:modulepreload"|preload"[^>]*as="script")[^>]*>\n?/g, '').replace(/<script type="importmap">.*?<\/script>\n/s, m => `${m}${html}\n`);
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const { js, html } = first(); const f = path.join(root, 'index.html'), page = fs.readFileSync(f, 'utf8'), next = link(page, html); fs.writeFileSync(path.join(root, 'src/core/first.js'), js); if (next !== page) fs.writeFileSync(f, next); console.log(`${html.split('\n').length} files of code in the first view${next !== page ? ', index.html changed' : ''}`); }
