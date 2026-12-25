// The party train through the real site: riders in separate browsers meet in one coach. Muted, always.
//   npx wrangler dev --port 8790      (after node tools/first.mjs && node tools/pack.mjs)
//   node tools/party-site-check.mjs [http://127.0.0.1:8790] [out folder]
import { chromium } from 'playwright'; import fs from 'node:fs';
const base = process.argv[2] || 'http://127.0.0.1:8790', out = process.argv[3] || 'shots/party-site'; fs.mkdirSync(out, { recursive: true });
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', n, x); }, w = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const errs = [], rider = async (who, size, phone) => { const c = await b.newContext({ viewport: size, hasTouch: phone, isMobile: phone, deviceScaleFactor: 1 }), p = await c.newPage(); p.on('pageerror', e => errs.push(`${who}: ${e.message}`)); p.on('console', m => m.type() === 'error' && errs.push(`${who}: ${m.text()} ${m.location().url || ''}`)); return p; };
const until = (p, f, a, ms = 25000) => p.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false), tap = (p, name) => p.getByRole('button', { name }).first().click({ timeout: 9000 }), shot = (p, n) => p.screenshot({ path: `${out}/${n}.png` });
const notices = async p => { for (let i = 0; i < 3; i++) { const q = p.locator('section.pt').getByRole('button', { name: /^(I understand|Got it|Agree|Continue|OK|Board|Start|Join)/i }).first(); if (await q.isVisible().catch(() => false)) { await q.click().catch(() => { }); await w(500); } else await w(300); } };
const A = await rider('A', { width: 1280, height: 720 }, false), B = await rider('B', { width: 390, height: 844 }, true);
await Promise.all([A.goto(base), B.goto(base)]); const t0 = Date.now(); ok('both sites ready', (await Promise.all([A, B].map(p => until(p, () => window.LINE?.ready, 0, 60000)))).every(Boolean), `${Date.now() - t0} ms`);
await w(2500); ok('the server hears nothing of the party before a tap' /* its files come during the opening, see src/core/rehearse.js */, await A.evaluate(() => !performance.getEntriesByType('resource').some(r => /\/api\//.test(r.name)))); await shot(A, '1-home');
await A.locator('.c-party').click(); ok('the boarding card opens', await until(A, () => !!document.querySelector('section.pt:not([hidden])'))); await w(900); await shot(A, '2-boarding'); await tap(A, /Start a private party/); await w(700); await shot(A, '3-code');
const code = await A.evaluate(() => document.querySelector('section.pt').innerText.match(/[A-Z2-9]{4}-[A-Z2-9]{4}/)?.[0]); ok('a party code is shown', !!code, code); await notices(A);
const aboard = p => until(p, () => document.getElementById('ui').classList.contains('partying')); ok('A is aboard', await aboard(A)); ok('the address keeps the party', (await A.evaluate(() => location.hash)) === `#party=${code}`, await A.evaluate(() => location.hash));
await B.evaluate(c => { location.hash = `party=${c}`; }, code); await w(1500); await shot(B, '4-link'); await notices(B); ok('B is aboard', await aboard(B)); await w(7000); await shot(A, '5-A-seat'); await shot(B, '6-B-seat');
const tokens = p => p.evaluate(() => document.querySelector('section.pt').innerText.slice(0, 260).replace(/\s+/g, ' ')); console.log('A:', await tokens(A)); console.log('B:', await tokens(B));
ok('the coach is drawn around the rider', await A.evaluate(() => !!window.LINE.train?.coach || !!window.LINE.ctx?.train?.coach));
const fps = p => p.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(), f = () => { n++; performance.now() - t < 3000 ? requestAnimationFrame(f) : r(Math.round(n / 3)); }; requestAnimationFrame(f); })); console.log('frames per second, A alone in front:', await fps(A));
await tap(A, /Take a job/); await w(700); await A.locator('section.pt').getByRole('button', { name: /Raise.*TT|Raise hand/ }).nth(1).click(); await w(1500); await A.keyboard.press('Escape'); await w(6000); await shot(A, '7-A-TT');
await tap(B, /^Order$/); await w(700); await shot(B, '8-B-menu'); await B.locator('section.pt').getByRole('button', { name: /Order/ }).nth(1).click().catch(() => { }); await w(2500); await shot(B, '9-B-ordered');
await tap(A, /Leave/); ok('A is back at the line', await until(A, () => !document.getElementById('ui').classList.contains('partying'))); await w(2500); await shot(A, '10-A-home');
ok('no errors in either browser', !errs.length, [...new Set(errs)].slice(0, 8).join('\n     ')); await b.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
