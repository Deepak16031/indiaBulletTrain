// Checker for the call cards (src/party/calls.js) on the bench page tools/calls-lab.html:
//   node tools/calls-check.mjs [--only layout,touch,keys,ring,pour,results,queue,cost,real] [--size 390x844] [--shots dir] [--base http://localhost:5080]
// Needs the dev server. Chrome only, headless and always with --mute-audio. One PASS / FAIL line per check, exit code 1 on any FAIL.
import { chromium } from '../node_modules/playwright/index.mjs';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { DRIVER, TICKETS, MENU, STATIONS, approachLines } from '../src/party/content.js';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const BASE = arg('--base', 'http://localhost:5080'), ONLY = (arg('--only', '') || '').split(',').filter(Boolean), SHOTS = arg('--shots', path.join(os.tmpdir(), 'calls-shots')), SIZES = arg('--size', '390x844,360x640,844x390,1280x720').split(',').map(s => s.split('x').map(Number));
fs.mkdirSync(SHOTS, { recursive: true });
const want = n => !ONLY.length || ONLY.includes(n), sleep = ms => new Promise(r => setTimeout(r, ms)); let bad = 0, good = 0;
const check = (name, ok, detail = '') => { ok ? good++ : bad++; if (!ok || !name.startsWith('  ')) console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.trim()}${detail !== '' ? '  -  ' + detail : ''}`); return ok; };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
const noise = [];
async function open(size, query = '', o = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 2, hasTouch: size[0] < 1000, isMobile: size[0] < 1000, ...o }), p = await ctx.newPage();
  p.on('console', m => { if (/error|warning/.test(m.type())) noise.push(`${query}: ${m.text()}`); }); p.on('pageerror', e => noise.push(`${query}: ${e.message}`));
  await p.goto(`${BASE}/tools/calls-lab.html?bare=1&${query}`); await p.waitForFunction(() => window.LAB?.ready); p.cdp = await ctx.newCDPSession(p); p.touch = size[0] < 1000; return p;
}
const fire = (p, k, o = {}) => p.evaluate(([k, o]) => LAB.fire(k, o), [k, o]), shot = (p, size, n) => p.screenshot({ path: path.join(SHOTS, `${size.join('x')}-${n}.png`) });
const clear = p => p.evaluate(() => { for (const id of [...LAB.S.state.calls.keys()]) LAB.S.hear({ t: 'result', call: id, ok: false, pay: 0, line: null, void: true }); });
const idle = p => p.waitForFunction(() => !LAB.calls.busy, null, { timeout: 9000 });
const middle = async (p, sel) => { const r = await p.locator(sel).first().boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
const down = async (p, [x, y]) => p.touch ? p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }) : (await p.mouse.move(x, y), p.mouse.down());
const up = async p => p.touch ? p.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : p.mouse.up();
const tap = async (p, sel) => { const at = await middle(p, sel); await down(p, at); await sleep(30); await up(p); };
const last = p => p.evaluate(() => LAB.sent.filter(e => e.t === 'answer').at(-1));
// What is wrong with what is on screen: clipped or overflowing text, small buttons, anything outside the window
const faults = p => p.evaluate(() => {
  const root = document.querySelector('.pc'), out = [], W = innerWidth, H = innerHeight, vis = e => e.checkVisibility({ visibilityProperty: true });
  for (const e of root.querySelectorAll('*')) { if (e.closest('.pc-live,.is-out') || !vis(e) || e.closest('svg')) continue; const r = e.getBoundingClientRect(), own = [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim());
    if (e.closest('.pc-rail') ? false : r.width && (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1)) out.push(`outside: ${e.className || e.tagName}`);
    if (e.tagName !== 'I' && !e.matches('.pc-rail,.pc-track,.pc-stop,.pc-train,.pc-doors') && (own || e.tagName === 'BUTTON') && (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' || e.scrollHeight > e.clientHeight + 3 && getComputedStyle(e).display !== 'inline')) out.push(`overflow: ${e.className || e.tagName} "${e.textContent.slice(0, 40)}" ${e.scrollWidth}/${e.clientWidth} ${e.scrollHeight}/${e.clientHeight}`);
    if (own) { const box = e.closest('.pc-card,.pc-desk,.pc-slip,.pc-sheet,button')?.getBoundingClientRect(), R = document.createRange(); R.selectNodeContents(e); const t = R.getBoundingClientRect(); if (box && !e.closest('.pc-rail') && (t.left < box.left - 1 || t.right > box.right + 1 || t.top < box.top - 2 || t.bottom > box.bottom + 2)) out.push(`text leaves its box: "${e.textContent.slice(0, 40)}"`); }
    if (e.tagName === 'BUTTON' && !e.inert && (r.width < 44 || r.height < 44)) out.push(`small: ${e.className} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (e.matches('.pc-answer,.pc-big,.pc-key') && W < 1000 && (r.height < 56 || r.width < 56)) out.push(`under 56: ${e.className} ${Math.round(r.width)}x${Math.round(r.height)}`); }
  const tall = root.getBoundingClientRect().height / H; if (W < 1000 && tall > .45) out.push(`covers ${(tall * 100).toFixed(0)}% of the screen`); return out;
});
const pad = k => /^(card|vigil|brake|depart|hornreq)$/.test(k) ? 'role=driver&' : '';
const KINDS = ['card', 'vigil', 'hornreq', 'depart', 'brake', 'ticket', 'person', 'react', 'pour', 'treat', 'rail', 'announce', 'flag'];

for (const size of SIZES) {
  const S = size.join('x');
  if (want('layout')) {
    let n = 0; const errs = []; const see = async (p, name, pic) => { await p.waitForTimeout(260); const f = await faults(p); n++; if (f.length) errs.push(`${name}: ${[...new Set(f)].join('; ')}`); if (pic) await shot(p, size, name); };
    const p = await open(size, 'hold=1&role=driver'), q = await open(size, 'hold=1'); await see(p, 'driver-idle', true);
    for (const k of KINDS) { const t = pad(k) ? p : q; await fire(t, k, k === 'brake' ? { ttl: 2.2 } : k === 'ticket' ? { v: 'passed' } : {}); await see(t, k, true); await clear(t); await sleep(k === 'brake' ? 60 : 0); await t.evaluate(() => { while (LAB.calls.busy) { const r = document.querySelector('.pc-result'); if (!r) break; r.click(); } }); }
    const quick = async (t, k, o, name) => { await fire(t, k, o); await see(t, name); await clear(t); await t.evaluate(() => document.querySelector('.pc-result')?.click()); await sleep(190); };
    for (const c of DRIVER.calls) await quick(p, 'card', { v: c.id }, `card ${c.id}`);
    for (const f of TICKETS.faults) await quick(q, 'ticket', { v: f.id }, `ticket ${f.id}`);
    for (const id of STATIONS) if (approachLines(id).length) await quick(q, 'announce', { v: id }, `announce ${id}`);
    for (const m of [...MENU.staples, ...MENU.regional, ...MENU.specials]) await quick(q, 'pour', { v: m.id, line: 'order-8' }, `pour ${m.id}`);
    for (const r of TICKETS.reactions) await quick(q, 'person', { v: r.id }, `person ${r.id}`);
    for (const f of [null, ...TICKETS.faults.map(x => x.id)]) { await q.evaluate(f => LAB.deal(f), f); await quick(q, 'react', {}, `react ${f}`); await q.evaluate(() => LAB.calls.chip.click()); await see(q, `own ticket ${f || 'valid'}`, f === 'yesterday' || !f); await q.keyboard.press('Escape'); }
    check(`${S} layout: ${n} cards, no overflow, nothing clipped, targets of 56 px on phones, at most 45% of a phone's screen`, !errs.length, errs.slice(0, 12).join(' | ')); await p.context().close(); await q.context().close();
  }
  if (want('touch') || want('keys')) for (const mode of ['touch', 'keys'].filter(want)) {
    const res = [], ok = (k, c, d) => { if (!c) res.push(`${k}: ${d}`); }, act = async (p, sel, key) => mode === 'touch' ? tap(p, sel) : p.keyboard.press(key);
    const p = await open(size, 'role=driver'), q = await open(size, '');
    const run = async (t, k, o, sel, key, test) => { await fire(t, k, o); await sleep(420); await act(t, sel, key); await sleep(150); const a = await last(t); ok(k, a && test(a.pick), `pick ${JSON.stringify(a)}`); ok(k, k === 'brake' || a && a.ms > 250 && a.ms < 900, `ms ${a?.ms}`); const r = await t.locator('.pc-result').count(); ok(k, r === 1, `${r} results shown`); const f = await faults(t); ok(k, !f.length, f.join('; ')); await shot(t, size, `${k}-answered`); await idle(t); };
    await run(p, 'card', {}, '.pc-key:nth-child(4)', '4', x => x === 'brake'); await run(p, 'vigil', {}, '.pc-key:nth-child(3)', '3', x => x === 'coast'); await run(p, 'hornreq', {}, '.pc-key:nth-child(1)', '1', x => x === 'horn'); await run(p, 'depart', {}, '.pc-over .pc-big', 'Space', x => x !== undefined); await run(p, 'brake', { ttl: 1 }, '.pc-dial-box', 'Space', x => x !== undefined);
    await run(q, 'ticket', { v: 'yesterday' }, '.pc-answer.is-check', '2', x => x === 'check'); await run(q, 'ticket', {}, '.pc-answer.is-wave', '1', x => x === 'wave'); await run(q, 'person', {}, '.pc-answer.is-check', '2', x => x === 'check'); await run(q, 'react', {}, '.pc-answer:nth-child(2)', '2', x => x === 'pockets'); await run(q, 'announce', {}, '.pc-answer:nth-child(3)', '3', x => x === 'ap-surat-3'); await run(q, 'flag', {}, '.pc-big', 'Space', x => x !== undefined);
    // press and hold
    await fire(q, 'pour'); await sleep(400); if (mode === 'touch') await down(q, await middle(q, '.pc-big')); else await q.keyboard.down('Space'); await sleep(900); await shot(q, size, 'pour-filling'); await sleep(300); if (mode === 'touch') await up(q); else await q.keyboard.up('Space'); await sleep(200); const a = await last(q); ok('pour', a?.pick > .5 && a.pick < 1, `pick ${a?.pick}`); await shot(q, size, 'pour-answered'); await idle(q);
    // the horn between calls, with its cool-down
    await sleep(100); const horns = () => p.evaluate(() => LAB.sent.filter(e => e.t === 'horn').length); await sleep(8200); await p.evaluate(() => { LAB.sent.length = 0; }); await act(p, '.pc-key:nth-child(1)', '1'); await sleep(80); await act(p, '.pc-key:nth-child(1)', '1'); await sleep(60); ok('horn', await horns() === 1, `${await horns()} horns sent for two presses`); await shot(p, size, 'horn-cooling');
    check(`${S} ${mode}: every card can be answered, with the right pick and a sane time`, !res.length, res.join(' | ')); await p.context().close(); await q.context().close();
  }
}
const P = SIZES[0];
if (want('ring')) {
  const p = await open(P, 'role=driver'); let worst = 0; const rows = [];
  await p.evaluate(() => { window.taps = []; addEventListener('pointerdown', e => taps.push(LAB.S.now() - (performance.now() - e.timeStamp) / 1000), true); });
  for (const off of [-600, -250, -80, 0, 90, 300, 900]) { await p.evaluate(() => { taps.length = 0; }); await fire(p, 'brake', { ttl: 1.6 }); const target = await p.evaluate(() => [...LAB.S.state.calls.values()][0].target), at = await middle(p, '.pc-dial-box'); await sleep(Math.max(0, await p.evaluate(([t, o]) => (t - LAB.S.now()) * 1000 + o, [target, off]))); await down(p, at); await up(p); await sleep(120);
    const a = await last(p), real = await p.evaluate(t => (taps[0] - t) * 1000, target), e = Math.abs(a.ms - real); worst = Math.max(worst, e); rows.push(`${off} asked, ${Math.round(real)} touched, ${a.ms} sent`); const line = await p.locator('.pc-result').innerText(); check(`  ring: the result says ${(Math.abs(a.ms) * .004).toFixed(1)} m`, line.includes((Math.round(Math.min(9.9, Math.abs(a.ms) * .004) * 10) / 10).toFixed(1)), line); await idle(p); }
  check('ring: the error sent is the moment of the touch within 30 ms', worst <= 30, `worst ${worst.toFixed(1)} ms; ${rows.join('; ')}`);
  // the picture agrees with the clock: at the target the ring lies on the mark
  await fire(p, 'brake', { ttl: 1.2 }); const seen = await p.evaluate(() => new Promise(done => { const c = [...LAB.S.state.calls.values()].at(-1), ring = document.querySelector('.pc-ring'), out = []; (function f() { const left = c.target - LAB.S.now(); out.push([left, new DOMMatrix(ring.style.transform).a * ring.firstChild.r.baseVal.value / document.querySelector('.pc-dial-mark').r.baseVal.value]); left < -.4 ? done(out) : requestAnimationFrame(f); })(); }));
  const near = seen.reduce((a, b) => Math.abs(b[0]) < Math.abs(a[0]) ? b : a); check('ring: it lies on the mark at the target', Math.abs(near[1] - 1) < .05, `scale ${near[1].toFixed(3)} at ${(near[0] * 1000).toFixed(0)} ms`);
  await idle(p).catch(() => { }); await fire(p, 'brake', { ttl: 5 }); await sleep(300); await tap(p, '.pc-dial-box'); await sleep(50); check('ring: a stray tap long before the mark costs nothing', (await p.evaluate(() => LAB.S.state.calls.size)) === 1 && /Not yet/.test(await p.locator('.pc-ask').innerText())); await p.context().close();
}
if (want('pour')) {
  const p = await open(P, ''); let worst = 0; const rows = []; await p.evaluate(() => { window.ups = []; for (const n of ['pointerdown', 'pointerup']) addEventListener(n, e => { if (n === 'pointerdown') ups.length = 0; ups.push(e.timeStamp); }, true); });
  for (const ms of [500, 1200, 1600, 2600]) { await fire(p, 'pour'); await sleep(300); await down(p, await middle(p, '.pc-big')); await sleep(ms); await up(p); await sleep(100); const a = await last(p), held = await p.evaluate(() => ups[1] - ups[0]), wantd = Math.min(1, held / 2000); worst = Math.max(worst, Math.abs(a.pick - wantd)); rows.push(`${Math.round(held)} ms: ${a.pick}`); await idle(p); }
  check('pour: the level is the time held', worst < .01, rows.join('; '));
  await fire(p, 'pour'); await sleep(300); const before = await p.evaluate(() => LAB.sent.length); await tap(p, '.pc-big'); await sleep(100); check('pour: a short tap is not a pour', await p.evaluate(() => LAB.sent.length) === before && await p.evaluate(() => LAB.S.state.calls.size) === 1); await p.context().close();
}
if (want('results')) for (const size of SIZES) {
  const errs = []; let n = 0; const p = await open(size, 'hold=1&role=driver'), q = await open(size, 'hold=1');
  const CASES = [...['card', 'vigil', 'depart', 'brake', 'hornreq', 'ticket', 'person', 'react', 'pour', 'announce', 'flag'].flatMap(k => [[k, { missed: true }], [k, { void: true }]]), ['card', { ok: false }], ['card', { ok: true }], ['brake', { ms: 60 }], ['brake', { ms: -900 }], ['brake', { ms: 2400 }], ['ticket', { pick: 'wave' }], ['ticket', { pick: 'check' }], ...TICKETS.faults.flatMap(f => [['ticket', { pick: 'check' }, { v: f.id }], ['ticket', { pick: 'wave' }, { v: f.id }]]), ['person', { pick: 'wave' }], ['person', { pick: 'check' }], ...['perfect', 'short', 'over', 'off'].map(grade => ['pour', { grade }]), ['announce', {}], ['flag', {}], ['flag', { late: true }], ['react', {}]];
  for (const [k, r, o = {}] of CASES) { const t = pad(k) ? p : q, id = await fire(t, k, k === 'brake' ? { ttl: 1 } : o); await t.evaluate(([id, r]) => LAB.result(id, r), [id, r]); await sleep(230); n++; const text = await t.locator('.pc-result').allInnerTexts(), f = await faults(t), name = `${k} ${JSON.stringify(r)} ${o.v || ''}`;
    if (text.length !== 1 || !text[0].trim()) errs.push(`${name}: ${text.length} results, "${text}"`); if (/\{|undefined|null|NaN/.test(text.join())) errs.push(`${name}: "${text}"`); if (f.length) errs.push(`${name}: ${f.join('; ')}`);
    const key = Object.entries(r).map(x => x.join('-')).join('_') || 'done'; if (!o.v || o.v === 'passed') await shot(t, size, `result-${k}-${key}${o.v ? '-' + o.v : ''}`); await t.evaluate(() => document.querySelector('.pc-result')?.click()); await sleep(190); }
  for (const how of ['caught', 'sorry', 'bluff', 'waved']) { await q.evaluate(h => { LAB.deal('yesterday'); LAB.outcome(h); }, how); await sleep(300); n++; const f = await faults(q), text = await q.locator('.pc-slip').innerText(); if (f.length || !text.trim() || /\{|undefined/.test(text)) errs.push(`outcome ${how}: "${text}" ${f.join('; ')}`); await shot(q, size, `own-ticket-${how}`); }
  check(`${size.join('x')} results: ${n} shapes shown, all words filled in, all fit`, !errs.length, errs.slice(0, 10).join(' | ')); await p.context().close(); await q.context().close();
}
if (want('queue')) {
  const p = await open(P, 'hold=0');
  await fire(p, 'flag', { ttl: 1 }); await sleep(1300); check('expiry: a missed call shows its line', /Missed/.test(await p.locator('.pc').innerText())); await sleep(2100); check('expiry: then it leaves', await p.locator('.pc-card').count() === 0 && !await p.evaluate(() => LAB.calls.busy));
  await p.evaluate(() => { LAB.S.down = true; LAB.S.hear({ t: 'call', id: 9001, kind: 'flag', at: LAB.S.now(), ttl: 1, station: 'surat' }); }); await sleep(4600); check('expiry: a call whose result never comes leaves too', await p.locator('.pc-card').count() === 0); await p.evaluate(() => { LAB.S.state.calls.delete(9001); LAB.S.down = false; });
  await p.evaluate(() => { const K = ['flag', 'announce', 'pour', 'ticket', 'react', 'pour', 'person', 'pour', 'flag', 'announce']; K.forEach((k, i) => setTimeout(() => LAB.fire(k), i * 95)); }); await sleep(1300);
  const top = await p.evaluate(() => ({ cards: document.querySelectorAll('.pc-card:not(.is-out)').length, more: document.querySelector('.pc-more:not([hidden])')?.textContent, kind: document.querySelector('.pc-card:not(.is-out)').className })); check('queue: ten calls in a second: one card on top, the rest counted', top.cards === 1 && /9 more/.test(top.more), JSON.stringify(top)); check('queue: the one that ends first is on top', /is-flag/.test(top.kind)); await shot(p, P, 'queue');
  for (let i = 0; i < 14 && await p.evaluate(() => LAB.S.state.calls.size); i++) { const pour = await p.locator('.pc-card:not(.is-out) .is-pour').count(); if (await p.locator('.pc-result').count()) { await p.evaluate(() => document.querySelector('.pc-result')?.click()); await sleep(260); } if (!await p.locator('.pc-card:not(.is-out)').count()) break; if (pour) { await down(p, await middle(p, '.pc-card:not(.is-out) .is-pour')); await sleep(400); await up(p); } else await tap(p, '.pc-card:not(.is-out) :is(.pc-answer,.pc-big)'); await sleep(200); }
  await sleep(300); const left = await p.evaluate(() => ({ open: LAB.S.state.calls.size, sent: LAB.sent.filter(e => e.t === 'answer').length, ids: new Set(LAB.sent.filter(e => e.t === 'answer').map(e => e.call)).size })); check('queue: they can be worked off one after the other, each answered once', !left.open && left.sent === left.ids && left.sent >= 9, JSON.stringify(left)); await sleep(3000); check('queue: and the screen is empty again', await p.locator('.pc-card').count() === 0);
  await fire(p, 'rail'); await sleep(300); await tap(p, '.pc-tab:nth-child(3)'); await sleep(250); check('rail: a tap brings another order to the counter', /Umbadiyu with/.test(await p.locator('.pc-item').innerText())); check('rail: no counter on top of it', await p.locator('.pc-more:not([hidden])').count() === 0); await shot(p, P, 'rail-chosen'); await p.context().close();
  const q = await open(P, ''); await fire(q, 'person'); await sleep(300); await tap(q, '.is-wave'); await sleep(200); const first = await q.locator('.pc-result').innerText(); await idle(q); await fire(q, 'ticket', { ttl: 8 }); await q.waitForFunction(() => document.querySelector('.pc-slip:not([hidden])'), null, { timeout: 5000 }).catch(() => { }); await sleep(250);
  const s = await q.evaluate(() => ({ slip: document.querySelector('.pc-slip').innerText, open: LAB.S.state.calls.size, answers: document.querySelectorAll('.pc-card .pc-answer:not(:disabled)').length })); check('waved on: "you find out soon", and the truth comes later beside the next card', /soon/.test(first) && /Slipped past/.test(s.slip) && s.open === 1 && s.answers === 2, JSON.stringify(s)); await shot(q, P, 'waved-on-truth'); await tap(q, '.is-wave'); await sleep(150); check('waved on: the next card can still be answered', (await last(q)).pick === 'wave' && await q.evaluate(() => LAB.S.state.calls.size) === 0); await q.context().close();
}
if (want('cost')) {
  for (const [name, q, k, o] of [['idle pad', 'role=driver&hold=1'], ['brake ring', 'role=driver&hold=1', 'brake', { ttl: 5.2 }], ['ticket', 'hold=1', 'ticket', {}]]) {
    const p = await open(P, q); await p.evaluate(() => { window.reads = 0; const wrap = (o, k) => { const d = Object.getOwnPropertyDescriptor(o, k); if (d.get) Object.defineProperty(o, k, { ...d, get() { reads++; return d.get.call(this); } }); else o[k] = function (...a) { reads++; return d.value.apply(this, a); }; }; for (const k of ['offsetWidth', 'offsetHeight', 'offsetTop', 'offsetLeft']) wrap(HTMLElement.prototype, k); for (const k of ['clientWidth', 'clientHeight', 'scrollWidth', 'scrollHeight', 'scrollTop', 'getBoundingClientRect', 'getClientRects']) wrap(Element.prototype, k); const g = getComputedStyle; window.getComputedStyle = (...a) => { reads++; return g(...a); }; });
    if (k) await fire(p, k, o); await sleep(150); await p.cdp.send('Performance.enable'); const M = async () => Object.fromEntries((await p.cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value])); const a = await M(); await p.evaluate(() => { reads = 0; LAB.cost.start(); }); await sleep(5000); const c = await p.evaluate(() => ({ ...LAB.cost.stop(), reads })), b = await M();
    const script = (b.ScriptDuration - a.ScriptDuration) * 1000 / c.n; check(`cost, 5 s of ${name}: under 1 ms of script a frame, no layout reads`, script < 1 && c.mean < 1 && c.reads === 0, `${c.n} frames, script ${script.toFixed(3)} ms a frame, update() mean ${c.mean.toFixed(3)} p95 ${c.p95.toFixed(2)} max ${c.max.toFixed(2)} ms, ${c.reads} reads, ${b.LayoutCount - a.LayoutCount} layouts`); await p.context().close();
  }
  const p = await open(P, 'role=driver&hold=1', { reducedMotion: 'reduce' }); await fire(p, 'brake', { ttl: 1 }); const x = await p.evaluate(() => document.querySelector('.pc-ring').style.transform); await sleep(400); check('reduced motion: the ring still closes', x !== await p.evaluate(() => document.querySelector('.pc-ring').style.transform)); await p.context().close();
}
if (want('real')) {
  const shift = async (role, secs, play) => {
    const p = await open(P, `real=1&role=${role}`), t0 = Date.now(); await p.waitForFunction(r => LAB.S.state.you?.role === r, role, { timeout: 90000 }).catch(() => { }); const has = await p.evaluate(() => LAB.S.state.you?.role); if (has !== role) { check(`real ${role}: a shift begins`, false, JSON.stringify(await p.evaluate(() => [LAB.S.state.status, LAB.S.state.phase]))); return p.context().close(); }
    await p.evaluate(() => { LAB.t0 = LAB.log.length; LAB.w0 = LAB.S.state.you.wallet; }); let shots = 0, unseen = 0; const end = Date.now() + secs * 1000;
    while (Date.now() < end) { const c = await p.evaluate(() => { const k = [...LAB.S.state.calls.values()][0]; return k && !document.querySelector('.pc-result') && document.querySelector('.pc-card:not(.is-out)') ? k : null; }); if (c) { await sleep(450); if (shots < 3) await shot(p, P, `real-${role}-${shots}`); await play(p, c); await sleep(200); if (await p.locator('.pc-result').count() !== 1) unseen++; if (shots++ < 3) await shot(p, P, `real-${role}-${shots - 1}-result`); } await sleep(120); }
    const r = await p.evaluate(() => { const L = LAB.log.slice(LAB.t0), R = L.filter(m => m.t === 'result' && m.call), w = L.filter(m => m.t === 'wallet'); return { answers: LAB.sent.filter(e => e.t === 'answer').length, results: R.length, right: R.filter(m => m.ok).length, missed: R.filter(m => m.why === 'missed').length, paid: R.reduce((a, m) => a + m.pay, 0), byCalls: w.filter(m => /call|pour|wave/.test(m.why)).reduce((a, m) => a + m.d, 0), wallet: LAB.S.state.you.wallet - LAB.w0, moves: w.reduce((a, m) => a + m.d, 0), errs: L.filter(m => m.t === 'err').map(m => m.code) }; });
    check(`real ${role}: every result stays to be read`, !unseen, `${unseen} vanished`); check(`real ${role}, ${secs} s: every call answered and the wallet moved as the results said`, r.results >= 3 && !r.missed && r.paid === r.byCalls && r.wallet === r.moves && !r.errs.length, JSON.stringify(r)); await p.context().close(); void t0;
  };
  // the script checks tickets the way a person would: against the strip on the card (the running order and the train's place)
  const tt = async (p, c) => { const wrong = await p.evaluate(async c => { if (!c.tk) return c.react !== 'calm'; const { scheduleOf } = await import('../src/party/engine.js'), st = LAB.S.state, ids = scheduleOf(st.dep).stops.map(s => s.id), k = c.tk, a = ids.indexOf(k.from), b = ids.indexOf(k.to), ph = st.phase, behind = ph.p === 'station' ? ph.i : ph.i - 1; return k.kind !== 'ticket' || k.cls === 'berth' || k.seat > 50 || k.train !== st.dep || b < 0 || b <= a || a > behind || b < ph.i; }, c); await tap(p, wrong ? '.pc-answer.is-check' : '.pc-answer.is-wave'); };
  const pantry = async (p, c) => { await down(p, await middle(p, '.pc-card:not(.is-out) .is-pour')); await sleep(c.c * 2000 - 15); await up(p); };
  // the same engine, answering inside the touch itself: a pressed answer must not send its own result away
  for (const [k, sel] of [['flag', '.pc-big'], ['pour', '.pc-big'], ['ticket', '.is-check'], ['announce', '.pc-answer']]) { const p = await open(P, 'hold=1'); await p.evaluate(() => { LAB.S.reply = ev => LAB.result(ev.call, { pick: ev.pick }); }); await fire(p, k); await sleep(400); await down(p, await middle(p, sel)); await sleep(500); await up(p); await sleep(200); check(`${k}: a result that comes at once stays`, await p.locator('.pc-result').count() === 1); await sleep(300); await tap(p, '.pc-result'); await sleep(300); check(`${k}: and a tap sends it away`, await p.locator('.pc-card').count() === 0); await p.context().close(); }
  await Promise.all([shift('tt', 90, tt), shift('pantry', 60, pantry)]);
}
check('no console errors or warnings', !noise.length, [...new Set(noise)].slice(0, 6).join(' | '));
await browser.close(); console.log(`\n${good} passed, ${bad} failed. Pictures: ${SHOTS}`); process.exit(bad ? 1 : 0);
