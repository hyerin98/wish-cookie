import * as THREE from 'three/webgpu';
import { $, tickTweens } from './core/utils.js';
import { FLAGS, reduceMotion } from './core/env.js';
import { renderer, scene, Q } from './core/renderer.js';
import { syncUniforms, P } from './core/params.js';
import { applyLighting } from './scene/lighting.js';
import { updateKitchen } from './scene/kitchen.js';
import { updateOven } from './scene/oven.js';
import { dust, dustInit, dustUpdate, snow, snowInit, snowUpdate } from './fx/particles.js';
import { updateCamera, rig, view } from './scene/camera.js';
import { postU, render } from './render/post.js';
import { layout } from './app/layout.js';
import { boot, updateFlow, onHidden } from './app/flow.js';

scene.add(dust, snow);
renderer.compute(dustInit); renderer.compute(snowInit);
syncUniforms(); applyLighting();
view('shape', true);
layout(true);

// ---------- 루프 ----------
const timer = new THREE.Timer(); timer.connect(document);
let frames = 0, acc = 0, dprDrops = 0;
function loop() {
  timer.update(); window.__frames = (window.__frames || 0) + 1;
  const dt = Math.min(timer.getDelta(), 0.05), t = timer.getElapsed();
  tickTweens(performance.now());
  updateFlow(dt, t);
  updateOven(dt);
  updateKitchen(t, reduceMotion);
  updateCamera(dt, t);
  postU.focus.value = rig.focus;
  postU.range.value = P.dofRange * Math.max(1, rig.dist / 5.5); // 멀리 볼수록 초점 범위도 넓게
  if (!reduceMotion) { renderer.compute(dustUpdate); renderer.compute(snowUpdate); }
  render();
  // 너무 느리면 해상도를 조금씩 낮춰요 (화질 단계 고정 ?q= 일 땐 그대로)
  frames++; acc += dt;
  if (acc > 3) {
    const fps = frames / acc; frames = 0; acc = 0;
    if (!FLAGS.quality && fps < 40 && dprDrops < 3 && renderer.getPixelRatio() > 1) {
      renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() - 0.35)); dprDrops++; layout();
    }
    window.__fps = fps;
  }
}
renderer.setAnimationLoop(loop);

// 백그라운드로 가면 멈추고 마이크를 놓아줘요
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { renderer.setAnimationLoop(null); onHidden(); }
  else { timer.reset?.(); renderer.setAnimationLoop(loop); }
});

// 글꼴: 기본은 번들(@fontsource), VITE_FONTS=cdn 빌드(아티팩트 미리보기용)는 Google Fonts
if (import.meta.env.VITE_FONTS !== 'cdn') import('./fonts.js');
await boot();
requestAnimationFrame(() => requestAnimationFrame(() => $('loader').classList.add('out')));
if (FLAGS.dev) import('./dev/panel.js').then((m) => m.devPanel());
window.__wc = { Q, renderer, scene };
