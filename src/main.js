import * as THREE from 'three/webgpu';
import { $, tickTweens } from './core/utils.js';
import { FLAGS, reduceMotion } from './core/env.js';
import { renderer, scene, camera, Q, perf } from './core/renderer.js';
import { syncUniforms, P } from './core/params.js';
import { applyLighting } from './scene/lighting.js';
import { updateKitchen } from './scene/kitchen.js';
import { updateOven } from './scene/oven.js';
import { dust, dustInit, dustUpdate, snow, snowInit, snowUpdate } from './fx/particles.js';
import { updateCamera, rig, view } from './scene/camera.js';
import { postU, render } from './render/post.js';
import { layout } from './app/layout.js';
import { boot, updateFlow, onHidden, ready } from './app/flow.js';

scene.add(dust, snow);
renderer.compute(dustInit); renderer.compute(snowInit);
syncUniforms(); applyLighting();
view('shape', true);
layout(true);

// ---------- 그림자 정리 ----------
// 키 라이트(스포트) 원뿔 밖의 소품은 그림자 패스에 넣지 않아요 (매 프레임 그림자 맵 비용 절약)
{
  const v = new THREE.Vector3(), T = new THREE.Vector3(0, 0, -0.6);
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh || !o.castShadow || o.userData.keepShadow) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    o.getWorldPosition(v);
    if (v.distanceTo(T) - o.geometry.boundingSphere.radius > 4.2) o.castShadow = false;
  });
}

// ---------- 셰이더 미리 준비 ----------
// 처음 등장하는 물체(슈가, 녹은 방울, 부스러기, 쪽지)가 나올 때 셰이더를 컴파일하느라 멈칫하지 않게
// 로딩 화면 뒤에서 전부 한 번씩 그려 둬요
async function warmup() {
  const hidden = [];
  scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  try { await renderer.compileAsync(scene, camera); } catch (e) { /* 미지원이면 그냥 그려요 */ }
  render();
  hidden.forEach((o) => { o.visible = false; });
}

// ---------- 루프 ----------
const timer = new THREE.Timer(); timer.connect(document);
let frames = 0, acc = 0, dprDrops = 0, lastSwitch = 0;
addEventListener('wc:step', () => { lastSwitch = performance.now(); });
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
  if (acc > 2) {
    const fps = frames / acc; frames = 0; acc = 0;
    // 50fps 아래로 버티면 그리는 해상도를 단계적으로 낮춰요 (최대 4번). 화면 전환 직후의 일시적 끊김은 무시
    if (!FLAGS.quality && fps < 50 && dprDrops < 4 && performance.now() - lastSwitch > 2500) {
      perf.scale *= 0.85; dprDrops++; layout();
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
await warmup();
requestAnimationFrame(() => requestAnimationFrame(() => { $('loader').classList.add('out'); setTimeout(ready, 450); }));
if (FLAGS.dev) import('./dev/panel.js').then((m) => m.devPanel());
window.__wc = { Q, renderer, scene };
