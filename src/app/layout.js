import { $ } from '../core/utils.js';
import { FLAGS } from '../core/env.js';
import { renderer, fitPixelRatio } from '../core/renderer.js';
import { setFree } from '../scene/camera.js';

// 화면 비율에 따라 UI 배치(세로/가로/릴스)를 정하고, 3D가 차지할 빈 영역을 카메라에 알려줘요
const app = $('app'), header = document.querySelector('.top'), panel = $('panel');
export const L = { W: 1, H: 1, land: false };
let lastW = 0, lastH = 0, lastPR = 0;
if (FLAGS.reel) document.body.classList.add('reel');
if (FLAGS.clean) document.body.classList.add('clean');

export function layout(snap = false) {
  let W = innerWidth, H = innerHeight;
  if (FLAGS.reel) {
    let h = H - 32, w = h * 9 / 16;
    if (w > W - 32) { w = W - 32; h = w * 16 / 9; }
    W = Math.round(w); H = Math.round(h);
    document.body.style.setProperty('--rw', W + 'px'); document.body.style.setProperty('--rh', H + 'px');
    app.style.setProperty('--s', (W / 400).toFixed(3));
  } else {
    app.style.setProperty('--s', W < 360 ? '0.92' : W > 1700 && H > 1000 ? '1.12' : '1');
  }
  const land = !FLAGS.reel && W / H > 1.05 && W >= 720;
  app.classList.toggle('land', land);
  L.W = W; L.H = H; L.land = land;
  const ratio = fitPixelRatio(W, H);
  if (W !== lastW || H !== lastH || ratio !== lastPR) { renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); lastW = W; lastH = H; lastPR = ratio; }

  const a = app.getBoundingClientRect();
  const hr = header.getBoundingClientRect();
  const shown = !panel.classList.contains('busy');
  const pr = panel.getBoundingClientRect();
  let x = 0, y, w = W, h;
  if (land) {
    y = H * 0.13; h = H * 0.84;
    if (shown) w = pr.left - a.left - 24;
  } else {
    y = hr.bottom - a.top + (app.dataset.step === 'write' ? 22 : 4);
    const bottom = shown ? pr.top - a.top - 8 : H * (FLAGS.reel ? 0.8 : 0.96);
    h = Math.max(H * 0.28, bottom - y);
    if (FLAGS.reel) w = W * 0.86;
  }
  setFree({ x, y, w: Math.max(W * 0.3, w), h }, W, H, snap);
}
let pendingResize;
addEventListener('resize', () => {
  cancelAnimationFrame(pendingResize);
  pendingResize = requestAnimationFrame(() => layout());
});
new ResizeObserver(() => layout()).observe(panel);
new ResizeObserver(() => layout()).observe(header);
panel.addEventListener('transitionend', () => layout());
