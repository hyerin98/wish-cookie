import * as THREE from 'three/webgpu';
import { $ } from './utils.js';
import { FLAGS, isTouch } from './env.js';

// WebGPU가 메인. 지원하지 않는 브라우저는 three가 알아서 WebGL2로 그려요.
export const canvas = $('stage');
export let renderer;
try {
  renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL: FLAGS.webgl, powerPreference: 'high-performance' });
  await renderer.init();
} catch (e) {
  $('loader').classList.add('out');
  $('err').hidden = false;
  throw e;
}
export const GPU = renderer.backend.isWebGPUBackend === true;
window.__prog?.(40);

// GPU 기기가 끊기면(드라이버 리셋 등) WebGL로 다시 열어요
renderer.onDeviceLost = () => {
  if (GPU && !FLAGS.webgl) location.replace(location.pathname + (location.search ? location.search + '&' : '?') + 'webgl' + location.hash);
};

// ---------- 화질 단계 ----------
// high: 데스크톱 WebGPU / medium: 모바일 WebGPU·데스크톱 WebGL / low: 모바일 WebGL
const mem = navigator.deviceMemory || 8;
// ultra(?q=ultra 전용): SSAO 노멀 프리패스까지. 장면 전체를 한 번 더 그려서 무거우니 기본값에선 뺐어요
// mobile: 휴대폰·태블릿. 해상도는 선명하게 두고 심도·그림자·입자를 줄여서 가볍게
let tier = FLAGS.quality || (isTouch ? 'mobile' : GPU ? (mem < 4 ? 'medium' : 'high') : 'medium');
if (!['ultra', 'high', 'medium', 'mobile', 'low'].includes(tier)) tier = 'medium';
const mob = tier === 'mobile';
const hi = tier === 'ultra' || tier === 'high';
export const Q = {
  tier,
  dpr: { ultra: 2, high: 2, medium: 1.75, mobile: mem <= 4 ? 2 : 2.5, low: 1.25 }[tier],
  // 레티나 큰 화면에서 픽셀 수가 폭증하지 않게 실제로 그리는 픽셀 수 상한
  maxPx: { ultra: 6.0e6, high: 3.0e6, medium: 2.0e6, mobile: mem <= 4 ? 1.3e6 : 1.82e6, low: 1.2e6 }[tier],
  minDpr: mob ? 2 : 0.75,                   // 자동 감속해도 이 아래로는 안 내려가요 (흐려지지 않게)
  shadow: { ultra: 2048, high: 2048, medium: 1536, mobile: mem <= 4 ? 768 : 1024, low: 1024 }[tier],
  shadowEvery: mob ? 4 : tier === 'low' ? 2 : 1, // 그림자 맵을 몇 프레임마다 다시 그릴지
  msaa: mob || tier === 'low' ? 0 : 4,
  ao: tier === 'ultra',
  dof: tier !== 'low' && !mob,
  N: hi ? 180 : mob ? 120 : 140,             // 쿠키 높이맵 격자
  sugar: 64,                                  // 슈가파우더는 꾸민 게 가려져서 뺐어요 (버퍼만 최소로)
  drops: 64,                                  // 녹는 방울 입자는 꺼둠 (버퍼만 최소로)
  crumbs: mob ? 420 : GPU ? (hi ? 3000 : 2200) : 1000,
  steam: mob ? 460 : GPU ? 2400 : 1200,       // 김·연기: 후~ 불기의 주인공
  snow: mob ? 90 : GPU ? 1500 : 600,
  lite: mob || tier === 'low',                // 보조 조명(달빛·벽 쪽 스포트·촛불 빛) 생략
  pile: GPU && !mob                                   // 부스러기 쌓기(atomic)는 WebGPU에서만
};

// 화면 크기·화질 단계·자동 감속(perf.scale)을 함께 고려한 픽셀 비율
export const perf = { scale: 1 };
export function fitPixelRatio(W, H) {
  const pr = Math.min(devicePixelRatio, Q.dpr, Math.sqrt(Q.maxPx / Math.max(1, W * H)));
  return Math.max(Math.min(pr, Q.minDpr), pr * perf.scale);
}
renderer.setPixelRatio(fitPixelRatio(innerWidth, innerHeight));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
if (Q.shadowEvery > 1) renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.0;

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);

const badge = $('gpu');
badge.textContent = (GPU ? 'WebGPU' : 'WebGL2') + ' · ' + tier;
