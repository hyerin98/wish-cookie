import { chromium } from 'playwright';
import path from 'path';
const HERE = path.dirname(new URL(import.meta.url).pathname);
import fs from 'fs';
// node shoot.mjs [dry|real] [quality] [speedScale]
const DRY = process.argv[2] !== 'real';
const Q = process.argv[3] || 'high';
const OUT = path.join(HERE, 'frames-long');
const URL_BASE = process.env.WC_URL || 'https://hyerin98.github.io/wish-cookie/';
const EXTRA = process.env.WC_EXTRA || '&webgl';
if (!DRY) { fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true }); }
const b = await chromium.launch({ headless: true, channel: process.env.WC_CHANNEL || undefined,
  args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: DRY ? 1 : 2 });
p.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0, 300)));
p.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text().slice(0, 200)); });
await p.addInitScript({ path: path.join(HERE, 'vt.js') });
await p.goto(`${URL_BASE}?reel&q=${Q}${EXTRA}`);
await p.waitForSelector('#loader.out', { timeout: 300000 });
await p.evaluate(() => window.__vt.stopPump());
const clip = await p.evaluate(() => { const r = document.getElementById('app').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
console.log('clip', JSON.stringify(clip));

const FPS = 30, DT = 1000 / FPS;
let frame = 0, acc = 0; const t0 = Date.now();
const step = (skip) => p.evaluate(async ([dt, skip]) => { window.__wcSkipRender = skip; await window.__vt.step(dt); }, [DT, skip]);
async function tick(speed = 1, onSub) {
  acc += speed; const n = Math.max(1, Math.round(acc)); acc -= n;
  for (let i = 0; i < n; i++) { if (onSub) await onSub(); await step(DRY || i < n - 1); }
  if (!DRY) await p.screenshot({ path: `${OUT}/f${String(frame).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92, clip, timeout: 600000 });
  frame++;
  if (frame % 30 === 0) console.log('frame', frame, ((Date.now() - t0) / frame / 1000).toFixed(1) + 's/f', await p.evaluate(() => document.getElementById('title').textContent));
}
const hold = async (sec, speed = 1) => { const n = Math.round(sec * FPS); for (let i = 0; i < n; i++) await tick(speed); };
const until = async (cond, speed, max = 600) => { for (let i = 0; i < max; i++) { if (await p.evaluate(cond)) return; await tick(speed); } console.log('until timeout', String(cond)); };
const notBusy = () => !document.getElementById('panel').classList.contains('busy');
const exists = (id) => p.evaluate((i) => !!document.getElementById(i), id);
const click = (sel) => p.evaluate((s) => document.querySelector(s).click(), sel);
const marks = {}; const mark = (k) => { marks[k] = frame; console.log('mark', k, frame); };
// 쿠키 중심의 화면 좌표
const cookieScreen = () => p.evaluate(() => {
  const { tray, camera } = window.__wc; const v = tray.getWorldPosition(new tray.position.constructor()); v.y += 0.12;
  v.project(camera); const r = document.getElementById('stage').getBoundingClientRect();
  return { x: r.x + (v.x * 0.5 + 0.5) * r.width, y: r.y + (-v.y * 0.5 + 0.5) * r.height, w: r.width };
});

// 천천히 보는 긴 버전: 대부분 실제 속도(1배), 오래 걷는 구간만 살짝 빠르게
mark('greet'); await hold(2.6);
await click('[data-k=star]'); await hold(1.2);
await click('[data-k=heart]'); await hold(1.8);
await click('#next'); await until(notBusy, 1); await hold(1.2);
mark('draw');
const c = await cookieScreen(); console.log('cookie', JSON.stringify(c));
const stroke = async (pts, perTick = 1) => {
  await p.mouse.move(...pts[0]); await p.mouse.down(); let k = 1;
  while (k < pts.length) { await tick(1, async () => { for (let j = 0; j < perTick && k < pts.length; j++, k++) await p.mouse.move(...pts[k]); }); }
  await p.mouse.up(); await hold(0.25);
};
// 하트 테두리를 따라 크랜베리 물결 (굵게)
await click('[data-c="1"]'); await click('[data-b="44"]'); await hold(0.4);
const R = c.w * 0.17;
const heart = (t) => { const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); return [x / 17, -y / 17]; };
const wave = []; for (let i = 0; i <= 70; i++) { const t = -Math.PI * 0.92 + (Math.PI * 1.84) * i / 70; const [x, y] = heart(t); const s = 0.78 + Math.sin(i * 0.9) * 0.025; wave.push([c.x + x * R * s * 1.15, c.y + y * R * s * 1.0 - R * 0.05]); }
await stroke(wave, 2);
// 금색 점 장식
await click('[data-c="4"]'); await click('[data-b="44"]'); await hold(0.3);
for (const [dx, dy] of [[-0.62, -0.42], [0.62, -0.42], [-0.42, 0.18], [0.42, 0.18], [0, 0.55]]) {
  await p.mouse.move(c.x + dx * R, c.y + dy * R); await p.mouse.down(); await p.mouse.move(c.x + dx * R + 3, c.y + dy * R + 2); await tick(1); await p.mouse.up(); await hold(0.2);
}
// 글자
await click('[data-c="2"]'); await hold(0.3);
for (const part of ['사', '사랑', '사랑해']) { await p.evaluate((v) => { document.getElementById('word').value = v; }, part); await hold(0.3); }
await hold(0.3); await click('#addt'); await hold(1.8);
// 쪽지
await click('#next'); await until(notBusy, 1); await hold(0.5);
const msg = '올해도 고마웠어! 메리 크리스마스 🎄';
for (let i = 1; i <= [...msg].length; i++) { await p.evaluate((v) => { const e = document.getElementById('msg'); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [...msg].slice(0, i).join('')); await tick(1); await tick(1); }
await p.evaluate(() => { const s = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }; s('to', '민경'); s('fr', '혜린'); });
await hold(1.2);
// 굽기 (걷는 구간만 1.5배)
mark('bake'); await click('#bake');
await until(() => document.getElementById('title').textContent.includes('굽는'), 1.4);
await until(() => document.getElementById('title').textContent.includes('띵'), 1.5);
await hold(1.0);
await until(notBusy, 1.4);
mark('sent'); await hold(2.2);
// 받는 사람
await click('#preview'); await until(() => !!document.getElementById('open'), 1.3); await hold(1.2);
await click('#open'); await until(() => !!document.getElementById('blow'), 1.3); await hold(1.5);
mark('blow');
await p.evaluate(() => { document.getElementById('blow').classList.add('on'); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); });
await until(() => !!document.getElementById('crk'), 1);
await p.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); document.getElementById('blow')?.classList.remove('on'); });
await hold(1.2);
mark('crack'); await click('#crk');
await until(() => !!document.getElementById('mine'), 1);
await hold(3.5);
mark('end');
console.log('TOTAL', frame, (frame / FPS).toFixed(1) + 's', JSON.stringify(marks), 'took', ((Date.now() - t0) / 1000).toFixed(0) + 's');
await b.close();
