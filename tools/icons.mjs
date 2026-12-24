// The PNG icons from public/icons/icon.svg: node tools/icons.mjs (needs Chrome). iOS and Android cut their own corners, so theirs are full squares.
import { chromium } from 'playwright'; import fs from 'node:fs';
const dir = 'public/icons', svg = fs.readFileSync(`${dir}/icon.svg`, 'utf8'), square = svg.replace(/ rx="\d+"/, ''), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] }), pg = await b.newPage();
for (const [name, size, art] of [['icon-96', 96, svg], ['apple-touch-icon', 180, square], ['icon-192', 192, square], ['icon-512', 512, square]]) { await pg.setViewportSize({ width: size, height: size }); await pg.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${art}`); await pg.screenshot({ path: `${dir}/${name}.png`, omitBackground: true }); console.log(name, fs.statSync(`${dir}/${name}.png`).size); }
await b.close();
