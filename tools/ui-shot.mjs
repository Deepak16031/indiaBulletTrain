// Interface screenshots and interactions with the page running live: node tools/ui-shot.mjs '<json steps>' outDir [query]
// step: {w,h} | {js} | {wait:sec} | {click:sel} | {tap:[x,y]} | {drag:[x0,y0,x1,y1]} | {key:'Tab'} | {hover:[x,y]} | {eval:'expr'} | {shot:'name', clip:[x,y,w,h]} | {go:'#hash'} ; several keys in one step run in that order
import { chromium } from 'playwright'; import fs from 'node:fs';
const [,, spec, out = 'shots/ui', query = 'm=terrain,line,train,ui'] = process.argv; const steps = JSON.parse(spec.trim().startsWith('[') ? spec : fs.readFileSync(spec)); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--enable-unsafe-swiftshader=false'] }), f = steps[0];
const cx = await b.newContext({ viewport: { width: f.w || 1600, height: f.h || 900 }, deviceScaleFactor: +(process.env.DPR || 1), hasTouch: !!process.env.TOUCH, isMobile: !!process.env.TOUCH, reducedMotion: process.env.REDUCED ? 'reduce' : 'no-preference' }), pg = await cx.newPage(), log = [];
pg.on('console', m => { if (/error|warn/.test(m.type())) log.push(`${m.type()}: ${m.text().slice(0, 400)} ${m.location().url || ''}`); }); pg.on('pageerror', e => log.push('pageerror: ' + e.message + (e.stack || '').slice(0, 300)));
const url = h => `http://localhost:${process.env.PORT || 5080}/?${query}${h || ''}`; await pg.goto(url(f.go)); if (!f.raw) await pg.waitForFunction('window.LINE && LINE.ready', null, { timeout: 120000 });
for (const s of steps) { try {
  if (s.w) await pg.setViewportSize({ width: s.w, height: s.h }); if (s.go && s !== f) await pg.goto(url(s.go)); if (s.click) await pg.click(s.click, { timeout: 4000 }); if (s.tap) await pg.mouse.click(...s.tap); if (s.hover) await pg.mouse.move(...s.hover);
  if (s.drag) { const [x, y, X, Y] = s.drag; await pg.mouse.move(x, y); await pg.mouse.down(); for (let i = 1; i <= 12; i++) { await pg.mouse.move(x + (X - x) * i / 12, y + (Y - y) * i / 12); await pg.waitForTimeout(25); } if (!s.hold) await pg.mouse.up(); }
  if (s.key) for (const k of [].concat(s.key)) await pg.keyboard.press(k); if (s.js) await pg.evaluate(j => (0, eval)(`(async()=>{${j}})()`), s.js); if (s.wait) await pg.waitForTimeout(s.wait * 1000);
  if (s.eval) console.log(s.eval.slice(0, 60), '=>', JSON.stringify(await pg.evaluate(j => (0, eval)(j), s.eval))); if (s.shot) { await pg.screenshot({ path: `${out}/${s.shot}.png`, ...(s.clip ? { clip: { x: s.clip[0], y: s.clip[1], width: s.clip[2], height: s.clip[3] } } : {}) }); }
} catch (e) { console.log('STEP FAILED', JSON.stringify(s).slice(0, 160), e.message.split('\n')[0]); } }
console.log('errors:', JSON.stringify(await pg.evaluate(() => window.LINE?.errors))); console.log([...new Set(log)].slice(0, 12).join('\n')); await b.close();
