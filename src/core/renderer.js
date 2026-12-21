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

// GPU 기기가 끊기면(드라이버 리셋 등) WebGL로 다시 열어요
renderer.onDeviceLost = () => {
  if (GPU && !FLAGS.webgl) location.replace(location.pathname + (location.search ? location.search + '&' : '?') + 'webgl' + location.hash);
};

// ---------- 화질 단계 ----------
// high: 데스크톱 WebGPU / medium: 모바일 WebGPU·데스크톱 WebGL / low: 모바일 WebGL
const mem = navigator.deviceMemory || 8;
// ultra(?q=ultra 전용): SSAO 노멀 프리패스까지. 장면 전체를 한 번 더 그려서 무거우니 기본값에선 뺐어요
let tier = FLAGS.quality || (GPU ? (isTouch || mem < 4 ? 'medium' : 'high') : (isTouch ? 'low' : 'medium'));
if (!['ultra', 'high', 'medium', 'low'].includes(tier)) tier = 'medium';
const hi = tier === 'ultra' || tier === 'high';
export const Q = {
  tier,
  dpr: { ultra: 2, high: 2, medium: 1.75, low: 1.25 }[tier],
  // 레티나 큰 화면에서 픽셀 수가 폭증하지 않게 실제로 그리는 픽셀 수 상한
  maxPx: { ultra: 6.0e6, high: 3.0e6, medium: 2.0e6, low: 1.2e6 }[tier],
  shadow: { ultra: 2048, high: 2048, medium: 1536, low: 1024 }[tier],
  msaa: tier === 'low' ? 0 : 4,
  ao: tier === 'ultra',
  dof: tier !== 'low',
  N: hi ? 180 : 140,             // 쿠키 높이맵 격자
  sugar: GPU ? (hi ? 36000 : 24000) : 12000,
  drops: GPU ? 16000 : 5000,
  crumbs: GPU ? (hi ? 4500 : 2600) : 1000,
  steam: GPU ? 2400 : 1200,
  snow: GPU ? 3000 : 800,
  pile: GPU                                   // 부스러기 쌓기(atomic)는 WebGPU에서만
};

// 화면 크기·화질 단계·자동 감속(perf.scale)을 함께 고려한 픽셀 비율
export const perf = { scale: 1 };
export function fitPixelRatio(W, H) {
  return Math.max(0.75, Math.min(devicePixelRatio, Q.dpr, Math.sqrt(Q.maxPx / Math.max(1, W * H))) * perf.scale);
}
renderer.setPixelRatio(fitPixelRatio(innerWidth, innerHeight));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.0;

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);

const badge = $('gpu');
badge.textContent = (GPU ? 'WebGPU' : 'WebGL2') + ' · ' + tier;
