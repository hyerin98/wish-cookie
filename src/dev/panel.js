import { P, DEFAULTS, syncUniforms } from '../core/params.js';
import { applyLighting } from '../scene/lighting.js';
import { applyPost, FX, buildOutput } from '../render/post.js';
import { Q } from '../core/renderer.js';

// 개발용 조절 패널 (?dev 일 때만 불러와요)
export async function devPanel() {
  const { GUI } = await import('three/addons/libs/lil-gui.module.min.js');
  const saved = JSON.parse(localStorage.getItem('wish-cookie-dev') || 'null');
  if (saved) Object.assign(P, saved);
  const gui = new GUI({ title: 'Wish Cookie dev' });
  const apply = () => { syncUniforms(); applyLighting(); applyPost(); localStorage.setItem('wish-cookie-dev', JSON.stringify(P)); };
  const f1 = gui.addFolder('조명');
  f1.add(P, 'exposure', 0.4, 2, 0.01); f1.add(P, 'keyInt', 0, 6, 0.05); f1.addColor(P, 'keyColor'); f1.add(P, 'fillInt', 0, 2, 0.01); f1.add(P, 'backInt', 0, 5, 0.05);
  f1.add(P, 'rimInt', 0, 30, 0.1); f1.add(P, 'envInt', 0, 2, 0.01); f1.add(P, 'candleInt', 0, 10, 0.1); f1.add(P, 'shadowRadius', 0, 12, 0.5);
  const f2 = gui.addFolder('후처리');
  f2.add(P, 'aoIntensity', 0, 3, 0.05); f2.add(P, 'aoRadius', 0.05, 1.5, 0.01);
  f2.add(P, 'bloomStrength', 0, 1.5, 0.01); f2.add(P, 'bloomRadius', 0, 1, 0.01); f2.add(P, 'bloomThreshold', 0, 2, 0.01);
  f2.add(P, 'dofRange', 0.3, 10, 0.05); f2.add(P, 'dofBokeh', 0, 8, 0.05);
  const fx = { ao: FX.ao, dof: FX.dof, bloom: FX.bloom };
  for (const k of ['ao', 'dof', 'bloom']) f2.add(fx, k).name(k + ' 켜기').onChange((v) => { FX[k] = v; if (k === 'ao' && !Q.ao) return; buildOutput(); });
  const f3 = gui.addFolder('쿠키·아이싱');
  f3.add(P, 'cookieDetail', 0, 2, 0.01); f3.add(P, 'edgeBrown', 0, 2, 0.01); f3.add(P, 'icingHeight', 0, 3, 0.01); f3.add(P, 'icingRough', 0.05, 1, 0.01); f3.add(P, 'icingGloss', 0, 1, 0.01);
  const f4 = gui.addFolder('카메라·입자');
  f4.add(P, 'fov', 18, 50, 0.5); f4.add(P, 'camDist', 0.6, 1.6, 0.01); f4.add(P, 'particleScale', 0.3, 3, 0.01);
  gui.onChange(apply);
  gui.add({ copy: () => navigator.clipboard.writeText(JSON.stringify(P, null, 2)) }, 'copy').name('프리셋 복사 (params.js)');
  gui.add({ reset: () => { Object.assign(P, DEFAULTS); localStorage.removeItem('wish-cookie-dev'); gui.controllersRecursive().forEach((c) => c.updateDisplay()); apply(); } }, 'reset').name('기본값으로');
  gui.add({ reel: () => { const u = new URL(location.href); u.searchParams.has('reel') ? u.searchParams.delete('reel') : u.searchParams.set('reel', ''); location.href = u; } }, 'reel').name('릴스 모드 전환');
  gui.add({ q: Q.tier }, 'q', ['ultra', 'high', 'medium', 'mobile', 'low']).name('화질 단계').onChange((v) => { const u = new URL(location.href); u.searchParams.set('q', v); location.href = u; });
  gui.close();
  apply();
}
