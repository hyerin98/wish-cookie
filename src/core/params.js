import { uniform } from 'three/tsl';

// 최종 프리셋 (개발 패널 ?dev 에서 조절 → "프리셋 복사"로 여기 붙여넣어요)
export const DEFAULTS = {
  exposure: 1.07,
  keyInt: 3.2, keyColor: '#ffe9d1',
  fillInt: 0.32, backInt: 0.7,
  rimInt: 9,
  envInt: 0.32,
  candleInt: 3.2,
  shadowRadius: 6,
  aoIntensity: 1.0, aoRadius: 0.4,
  bloomStrength: 0.32, bloomRadius: 0.55, bloomThreshold: 0.9,
  dofRange: 2.2, dofBokeh: 1.2,
  cookieDetail: 1.0, edgeBrown: 1.0, icingHeight: 1.18, icingRough: 0.34, icingGloss: 0.5,
  particleScale: 1.0,
  fov: 30, camDist: 1.0
};
export const P = { ...DEFAULTS };

// 셰이더에 바로 연결되는 값
export const U = {
  bake: uniform(0),
  detail: uniform(P.cookieDetail),
  edge: uniform(P.edgeBrown),
  icingH: uniform(P.icingHeight),
  icingRough: uniform(P.icingRough),
  icingGloss: uniform(P.icingGloss),
  heat: uniform(0),
  sugar: uniform(0),        // 쿠키 위 슈가파우더 막 (0~1)
  aoInt: uniform(P.aoIntensity)
};
export function syncUniforms() {
  U.detail.value = P.cookieDetail; U.edge.value = P.edgeBrown; U.icingH.value = P.icingHeight;
  U.icingRough.value = P.icingRough; U.icingGloss.value = P.icingGloss; U.aoInt.value = P.aoIntensity;
}
