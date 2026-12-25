// Build dist/: a copy that any static host can serve, with about 700 files. Code stays as written. --few: about 300 files, for hosts that limit their number; phones then download more.
// Tiles that always load together share a bundle; models become JSON (base64), because some hosts refuse .glb files. See tools/packed-shim.js.
import fs from 'node:fs'; import path from 'node:path'; import { first, link } from './first.mjs'; import { half } from './heights.mjs'; import { fill, pageOf, PAGES, GONE, HOME, SITE, picture } from './share.mjs';
const out = 'dist'; fs.rmSync(out, { recursive: true, force: true }); const files = [], packs = {};
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name.startsWith('.') ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const put = (f, data) => { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.writeFileSync(path.join(out, f), data); files.push([f, data.length]); };
const lead = first(), few = process.argv.includes('--few'), shim = fs.readFileSync('tools/packed-shim.js', 'utf8').replace(few ? '\\.(h\\.)?png$/' : /$^/, '\\.(h\\.)?\\w+$/'), packOf = new Function(shim.match(/^const packOf = .*$/m)[0] + ' return packOf;')();
const page = t => link(fill(t), lead.html).replace('<script type="importmap">', () => `<script>window.LINE_PACKED=1;window.LINE_PAGES=${JSON.stringify(PAGES.map(p => p.id))}</script>\n<script type="importmap">`);
for (const f of ['index.html', ...walk('src'), ...walk('vendor'), ...walk('public')]) {
  const b = fs.readFileSync(f), n = packOf(f);
  if (/^public\/tiles\/[1-6]\/.*\.png$/.test(f)) { const g = f.replace(/png$/, 'h.png'); (packs[packOf(g)] ||= {})[g] = half(b).toString('base64'); } // a second, smaller copy for phones
  if (n) (packs[n] ||= {})[f] = b.toString('base64');
  else if (f === 'index.html') put(f, Buffer.from(page(b.toString())));
  else if (f === 'src/core/first.js') put(f, lead.js);
  else if (f === 'src/core/packed.js') put(f, shim);
  else if (f.endsWith('.glb')) put(f.replace(/\.glb$/, '.json'), JSON.stringify({ glb: b.toString('base64') }));
  else put(f.endsWith('LICENSE') ? f + '.txt' : f, b);
}
// Shared links: one light page per place, see tools/share.mjs
for (const p of [HOME, ...PAGES]) if (!fs.existsSync(picture(p.id))) throw Error(`${picture(p.id)} is missing: node tools/share-pictures.mjs ${p.id}`);
for (const p of PAGES) put(`s/${p.id}/index.html`, Buffer.from(pageOf(p))); for (const id of GONE) put(`s/${id}/index.html`, Buffer.from(pageOf({ ...HOME, id }, HOME)));
for (const n in packs) put(`packs/${n}.json`, JSON.stringify(packs[n]));
// Map tiles and fonts never change under the same name: a browser may keep them. Everything else is asked for again, so that a new version shows at once
put('_headers', ['/public/tiles/*', '/packs/t*', '/packs/h*', '/src/ui/fonts/*'].map(p => `${p}\n  Cache-Control: public, max-age=2592000\n`).join(''));
const mb = files.reduce((s, f) => s + f[1], 0) / 1e6; console.log(`${files.length} files, ${mb.toFixed(1)} MB in ${out}/, for ${SITE}`); for (const [f, n] of files.sort((a, b) => b[1] - a[1]).slice(0, 5)) console.log((n / 1e6).toFixed(2), f);
