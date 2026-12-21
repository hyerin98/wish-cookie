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
let tier = FLAGS.quality || (GPU ? (isTouch || mem < 4 ? 'medium' : 'high') : (isTouch ? 'low' : 'medium'));
if (!['high', 'medium', 'low'].includes(tier)) tier = 'medium';
export const Q = {
  tier,
  dpr: { high: 2, medium: 1.75, low: 1.25 }[tier],
  shadow: { high: 2048, medium: 1536, low: 1024 }[tier],
  msaa: tier === 'low' ? 0 : 4,
  ao: tier === 'high',
  dof: tier !== 'low',
  N: tier === 'high' ? 180 : 140,             // 쿠키 높이맵 격자
  sugar: GPU ? (tier === 'high' ? 60000 : 30000) : 12000,
  drops: GPU ? 16000 : 5000,
  crumbs: GPU ? (tier === 'high' ? 6000 : 3500) : 1200,
  steam: GPU ? 2400 : 1200,
  snow: GPU ? 3000 : 800,
  pile: GPU                                   // 부스러기 쌓기(atomic)는 WebGPU에서만
};

renderer.setPixelRatio(Math.min(devicePixelRatio, Q.dpr));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.0;

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);

const badge = $('gpu');
badge.textContent = (GPU ? 'WebGPU' : 'WebGL2') + ' · ' + tier;
