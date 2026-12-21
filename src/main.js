import './fonts.js';
import './bakery.css';
import * as THREE from 'three/webgpu';
import { $, tickTweens, mergeChildren } from './core/utils.js';
import { FLAGS, reduceMotion } from './core/env.js';
import { renderer, scene, camera, Q, perf } from './core/renderer.js';
import { syncUniforms, P } from './core/params.js';
import { applyLighting } from './scene/lighting.js';
import { updateKitchen, kitchen } from './scene/kitchen.js';
import { updateOven, oven, chamber } from './scene/oven.js';
import { snow, snowInit, snowUpdate } from './fx/particles.js';
import { updateCamera, rig, view, VIEWS } from './scene/camera.js';
import { postU, render, FX, buildOutput } from './render/post.js';
import { layout } from './app/layout.js';
import { boot, S, updateFlow, onHidden, ready } from './app/flow.js';
import { bakers } from './scene/bakers.js';
import { tray } from './scene/tray.js';

scene.add(snow);
renderer.compute(snowInit);
syncUniforms(); applyLighting();
view('shape', true);
layout(true);

// ---------- 정적 소품 합치기 ----------
// 부엌·오븐의 움직이지 않는 부품을 재질별로 합쳐 그리기 호출을 줄여요 (휴대폰에서 특히 효과가 커요)
for (const g of [kitchen, oven]) { const groups = []; g.traverse((o) => { if (o.isGroup || o === g) groups.push(o); }); groups.forEach(mergeChildren); }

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
// 지금 보이는 물체는 로딩 화면 동안 비동기로 컴파일하고(메인 스레드를 막지 않게),
// 나중에 등장하는 물체(슈가, 부스러기, 쪽지 등)는 화면을 띄운 뒤 뒤에서 하나씩 준비해요
async function warmup() {
  try { await renderer.compileAsync(scene, camera); } catch (e) { /* 미지원이면 첫 프레임에서 */ }
  window.__prog?.(92);
}
async function warmHidden() {
  const hidden = [];
  scene.traverse((o) => { if (!o.visible && (o.isMesh || o.isSprite)) hidden.push(o); });
  for (const o of hidden) {
    if (o.visible) continue;
    o.visible = true; let p;
    try { p = renderer.compileAsync(o, camera, scene); } catch (e) { /* 무시 */ }
    o.visible = false;
    try { await p; } catch (e) { /* 무시 */ }
    await new Promise((r) => setTimeout(r, 30));
  }
}

// ---------- 루프 ----------
const timer = new THREE.Timer(); timer.connect(document);
let lastFrame = 0, lastAction = 0;
for (const type of ['pointerdown','pointermove','keydown']) addEventListener(type,()=>{lastAction=performance.now()}, {passive:true});
let frames = 0, acc = 0, dprDrops = 0, lastSwitch = 0;
addEventListener('wc:step', () => { lastSwitch = performance.now(); });
function loop() {
  const now = performance.now();
  // 손을 대지 않는 동안은 초당 30장만 그려 발열을 줄인다.
  if (Q.lite && ['shape','letter','sent','letterOpen','arrive','write','crack'].includes(S.step)
      && now-Math.max(lastSwitch,lastAction) > 2400 && now-lastFrame < 31) return;
  lastFrame = now;
  timer.update(); window.__frames = (window.__frames || 0) + 1;
  const dt = Math.min(timer.getDelta(), 0.085), t = timer.getElapsed();
  tickTweens(performance.now());
  updateFlow(dt, t);
  updateOven(dt);
  updateKitchen(t, reduceMotion);
  updateCamera(dt, t);
  // 오븐의 뚜껑만 보일 때 랙, 열선, 내부 벽은 그리지 않는다.
  chamber.visible = !Q.lite || camera.rotation.x > -0.69;
  postU.focus.value = rig.focus;
  postU.range.value = P.dofRange * Math.max(1, rig.dist / 5.5); // 멀리 볼수록 초점 범위도 넓게
  snow.visible = !reduceMotion && (!Q.lite || rig.name === 'oven' || rig.name === 'bake');
  if (snow.visible) renderer.compute(snowUpdate);
  if (Q.shadowEvery > 1 && (window.__frames===1 || window.__frames % Q.shadowEvery === 0)) renderer.shadowMap.needsUpdate = true;
  render();
  // 너무 느리면 해상도를 조금씩 낮춰요 (화질 단계 고정 ?q= 일 땐 그대로)
  frames++; acc += dt;
  if (acc > 2) {
    const fps = frames / acc; frames = 0; acc = 0;
    // 50fps 아래로 버티면 그리는 해상도를 단계적으로 낮춰요 (최대 4번). 화면 전환 직후의 일시적 끊김은 무시
    // 느리면: 먼저 무거운 효과(심도 → 빛번짐)를 끄고, 그래도 느리면 해상도를 조금씩 (단계별 하한까지만)
    if (Q.tier==='mobile' && !FLAGS.quality && fps<24 && perf.scale===1 && now-lastSwitch>2200) {
      // 장시간 느린 기기는 2배까지 한 번만 조정해 프레임 버퍼 재할당을 최소화한다.
      perf.scale=.8;
      layout();
    }
    if (!Q.lite && !FLAGS.quality && fps < 48 && dprDrops < 5 && performance.now() - lastSwitch > 2500) {
      if (FX.dof) { FX.dof = false; buildOutput(); }
      else if (FX.bloom && dprDrops >= 2) { FX.bloom = false; buildOutput(); }
      else { perf.scale *= 0.88; layout(); }
      dprDrops++;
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


window.__prog?.(60);
await boot();
window.__prog?.(72);
await warmup();
requestAnimationFrame(() => requestAnimationFrame(() => {
  window.__prog?.(100);
  setTimeout(() => { $('loader').classList.add('out'); setTimeout(ready, 450); setTimeout(warmHidden, 1450); }, 250);
}));
if (FLAGS.dev) import('./dev/panel.js').then((m) => m.devPanel());
window.__wc = { Q, renderer, scene, bakers, tray, rig, view, VIEWS };
