// Pictures for shared links, 1200 x 630: node tools/share-pictures.mjs [id ...]   (no id: all of them, about a minute)
// Needs Chrome and the dev server (npm run dev; PORT for another port). What each picture shows stands in tools/share.mjs. Writes public/share/<id>.jpg. OUT=folder writes somewhere else.
// The size limits matter: WhatsApp leaves out large pictures, and the set travels with the site.
import { chromium } from 'playwright'; import fs from 'node:fs'; import { HOME, PAGES, CARDS, SIZE, NAME } from './share.mjs'; import { NAMES } from '../src/ui/names.js';
const cards = process.argv.includes('--cards') /* the small pictures of the first screen: public/home/<id>.webp, no words */, ask = process.argv.slice(2).filter(a => a !== '--cards'), all = cards ? CARDS : [HOME, ...PAGES], todo = ask.length ? all.filter(p => ask.includes(p.id)) : all, out = process.env.OUT || (cards ? 'public/home' : 'public/share'), base = `http://localhost:${process.env.PORT || 5080}`, [w, h] = cards ? [720, 480] : SIZE;
const lost = ask.filter(id => !all.some(p => p.id === id)); if (lost.length) throw Error(`not in tools/share.mjs: ${lost.join(', ')}`); fs.mkdirSync(out, { recursive: true });
const KB = p => p.id === 'home' ? 230 : 135, QUALITY = [88, 84, 80, 76, 72, 68, 64, 60, 56, 52, 48];
const b64 = f => fs.readFileSync(f).toString('base64'), face = (name, f, more = '') => `@font-face{font-family:"${name}";src:url(data:font/woff2;base64,${b64(`src/ui/fonts/${f}.woff2`)}) format("woff2");${more}}`;
const css = `${face('Anek Latin', 'anek-latin', 'font-weight:300 800;font-stretch:75% 125%')}${face('Anek Devanagari', 'anek-devanagari-names', 'font-weight:500 700;unicode-range:U+0900-097F,U+200C-200D')}${face('Anek Gujarati', 'anek-gujarati-names', 'font-weight:500 700;unicode-range:U+0A80-0AFF')}
*{box-sizing:border-box;margin:0}body{width:${w}px;height:${h}px;overflow:hidden;position:relative;background:#06131d;color:#fff;font-family:"Anek Latin","Anek Devanagari","Anek Gujarati",sans-serif;-webkit-font-smoothing:antialiased}
#pic{position:absolute;inset:0;width:100%;height:100%}
.shade{position:absolute;inset:0;background:linear-gradient(to top,rgba(6,19,29,.9) 0,rgba(6,19,29,.72) 20%,rgba(6,19,29,.28) 36%,rgba(6,19,29,0) 48%),radial-gradient(ellipse 760px 330px at 180px 600px,rgba(6,19,29,.85),rgba(6,19,29,0))}
.name{position:absolute;left:56px;top:40px;font-size:38px;line-height:1;font-weight:750;font-stretch:112%;letter-spacing:-.01em;text-shadow:0 0 18px rgba(3,10,16,.75),0 1px 3px rgba(3,10,16,.6)}
.name span{font-weight:550;font-stretch:100%;letter-spacing:0;margin-left:16px}
.words{position:absolute;left:56px;right:56px;bottom:40px}
h1{font-weight:780;font-stretch:104%;letter-spacing:-.022em;line-height:.98;text-wrap:balance;text-shadow:0 0 26px rgba(4,14,22,.55)}
.small{font-size:40px;line-height:1.1;font-weight:650;margin-top:14px;color:#ffc91f}
.board{display:inline-block;background:#ffc91f;color:#000;border-radius:10px;padding:13px 28px 4px}.board h1{text-shadow:none}
.board .alt{font-size:40px;line-height:1.15;font-weight:650;display:flex;gap:26px}.board h1{font-size:108px;font-stretch:108%;line-height:.96;text-transform:uppercase;letter-spacing:-.01em}`;
const words = p => { if (!p.board) return `<h1>${p.big}</h1><p class="small">${p.small}</p>`; const n = Object.values(NAMES).find(q => q.slug === p.board); return `<div class="board"><p class="alt">${[n.hi, n.gu].filter(Boolean).map(t => `<span>${t}</span>`).join('')}</p><h1>${n.en}</h1></div><p class="small">${p.small}</p>`; };

const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), log = [];
try {
  const pg = await b.newPage({ viewport: { width: w, height: h } }), art = await b.newPage({ viewport: { width: w, height: h } }); pg.on('pageerror', e => log.push(e.message));
  await art.setContent(`<style>${css}</style><img id="pic"><div class="shade"></div><p class="name">${NAME}<span>3D model</span></p><div class="words"></div>`); await pg.bringToFront();
  await pg.goto(`${base}/?shot&m=terrain,sky,line,stations,train,sites,life,post`); await pg.addStyleTag({ content: '#ui{display:none}' }); await pg.waitForFunction('window.LINE && LINE.ready', null, { timeout: 90000 });
  await pg.evaluate(async () => { const { makePlaces } = await import('/src/ui/places.js'); window.PLACES = makePlaces(LINE, LINE.clock.date); LINE.data = { ...LINE.data, headline: {}, openingSchedule: [] }; /* the screens of the cab then leave out the figures of the day */ });
  let sum = 0; for (const p of todo) {
    // the pose of the place as the site has it, a little closer; then steps until the land and the works have arrived
    const n = await pg.evaluate(async v => {
      const L = LINE, D = L.director, T = L.train; L.paused = true; D.inset = { l: 0, r: 0, t: 0, b: 0, ...v.inset }; D.shift.w = 0; /* the words cover the lower left: the subject moves out of their way at once */ L.env.hour = v.hour; L.bus.emit('hour', v.hour); for (const q of L.sites) q.exit(); T.run = false;
      const at = v.s ?? T.s, still = () => { T.s = at; T.v = v.v || 0; }, q = v.place && PLACES.by.get(v.place); if (v.place && !q) throw Error(`no place ${v.place}`);
      if (v.mode) { T.dir = -1; still(); D.setMode(v.mode); D.blend = 1; Object.assign(D.cur, v.o); D.goal = { ...D.cur }; Object.assign(D.look, v.look); Object.assign(D.seen, v.look); }
      else { D.setMode('orbit'); D.blend = 1; q?.site?.enter(); Object.assign(D.cur, v.pose || (q.site ? { ...q.site.pose, ...v.o } : D.poseAt(q.s, { ...q.pose, ...v.o }))); D.goal = { ...D.cur }; }
      let n = 0, calm = 0; while (n < 700 && calm < 24) { still(); L.step(1 / 30); n++; calm = L.mods.terrain.idle && !(L.busy > 0) ? calm + 1 : 0; if (n % 2) await new Promise(r => setTimeout(r, 4)); } return n;
    }, p.view); if (n >= 700) log.push(`${p.id}: the land had not finished loading`);
    const raw = (await pg.screenshot()).toString('base64');
    if (cards) { const webp = Buffer.from(await art.evaluate(async raw => { const i = new Image(); i.src = 'data:image/png;base64,' + raw; await i.decode(); const c = document.createElement('canvas'); c.width = 432; c.height = 288; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, 432, 288); return c.toDataURL('image/webp', .8).split(',')[1]; }, raw), 'base64'); fs.writeFileSync(`${out}/${p.id}.webp`, webp); sum += webp.length; console.log(`${p.id} ${(webp.length / 1000).toFixed(0)} KB`); continue; }
    await art.evaluate(async ([raw, words]) => { const i = document.getElementById('pic'); i.src = 'data:image/png;base64,' + raw; await i.decode(); const e = document.querySelector('.words'); e.innerHTML = words; await document.fonts.ready;
      const t = e.querySelector(':scope > h1'); if (t) for (let s = 116; s >= 84; s -= 4) { t.style.fontSize = `${s}px`; if (t.offsetHeight < s * 1.3) break; if (s <= 100 && t.offsetHeight < s * 2.2) break; } /* one line if it can be big, or else two */ }, [raw, words(p)]);
    let q, jpg; for (q of QUALITY) { jpg = await art.screenshot({ type: 'jpeg', quality: q }); if (jpg.length <= KB(p) * 1000) break; } if (jpg.length > KB(p) * 1000) log.push(`${p.id}: ${jpg.length} bytes is over the limit`);
    fs.writeFileSync(`${out}/${p.id}.jpg`, jpg); sum += jpg.length; console.log(`${p.id} ${(jpg.length / 1000).toFixed(0)} KB, quality ${q}`);
  }
  log.push(...await pg.evaluate(() => LINE.errors)); console.log(`${todo.length} pictures, ${(sum / 1e6).toFixed(2)} MB in ${out}/`);
} finally { await b.close(); }
if (log.length) { console.log([...new Set(log)].join('\n')); process.exitCode = 1; }
