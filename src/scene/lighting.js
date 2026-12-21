import * as THREE from 'three/webgpu';
import { renderer, scene, Q } from '../core/renderer.js';
import { P } from '../core/params.js';

// ---------------------------------------------------------------
// 조명: 디저트 제품 촬영처럼
//  key  넓고 부드러운 주광 (그림자)      fill 반구광으로 어두운 면 살짝
//  rim  뒤에서 쿠키 테두리를 따뜻하게    env  절차적으로 만든 따뜻한 스튜디오 반사
//  moon 창밖 푸른 달빛 (색 대비)
// ---------------------------------------------------------------
export const BG = new THREE.Color('#140d0a');
scene.background = BG;
scene.fog = new THREE.Fog(BG, 16, 36);

// 절차적 환경맵: 어두운 방 + 위쪽 큰 소프트박스 + 오븐 쪽 따뜻한 빛 + 창문 쪽 푸른 빛
{
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(24, 12, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color('#2b1d15'), side: THREE.BackSide }));
  env.add(room);
  const panel = (w, h, col, k, pos, look) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(...look); env.add(m);
  };
  panel(10, 6, '#fff1de', 3.2, [-3, 5.8, 5], [0, 0, 0]);     // 위 앞쪽 소프트박스
  panel(6, 3, '#ffb36b', 2.2, [0, 2, -10], [0, 0, 0]);       // 오븐·전구 쪽
  panel(4, 4, '#7d95c9', 1.2, [-10, 3, -6], [0, 0, 0]);      // 창문
  panel(14, 1.2, '#ffdcb0', 1.0, [0, 5.9, 0], [0, 0, 0]);   // 천장 띠
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0.03).texture;
  pm.dispose();
}
scene.environmentIntensity = P.envInt;

// 키 라이트는 스포트라이트: 쟁반 위에만 빛이 고이고 주변은 자연스럽게 어두워져요 (제품 촬영 조명)
export const key = new THREE.SpotLight(P.keyColor, P.keyInt, 0, 0.36, 1, 0);
key.position.set(-3.6, 9.5, 5.8);
key.target.position.set(0, 0, -0.6);
key.castShadow = true;
key.shadow.mapSize.set(Q.shadow, Q.shadow);
key.shadow.camera.near = 4; key.shadow.camera.far = 24;
key.shadow.radius = P.shadowRadius; key.shadow.blurSamples = 16;
key.shadow.bias = -0.0002; key.shadow.normalBias = 0.02;
scene.add(key, key.target);
// 오븐·벽 쪽을 은은하게 비추는 보조 조명 (그림자 없음)
export const back = new THREE.SpotLight('#ffd7a8', 1.2, 0, 0.62, 1, 0);
back.position.set(2.5, 9, 1); back.target.position.set(0, 2, -8);
scene.add(back, back.target);

export const fill = new THREE.HemisphereLight('#ffe3c4', '#3a2418', P.fillInt);
scene.add(fill);

export const rim = new THREE.SpotLight('#ffc98a', P.rimInt, 14, 0.55, 1, 1.4);
rim.position.set(3.4, 3.4, -4.2); rim.target.position.set(0, 0.1, 0);
scene.add(rim, rim.target);

export const moon = new THREE.DirectionalLight('#8ea6dc', 0.35);
moon.position.set(-9, 5, -12); moon.target.position.set(-2, 0, -4);
if (!Q.lite) scene.add(moon, moon.target);

export function applyLighting() {
  key.intensity = P.keyInt; back.intensity = Q.lite ? 2.35 : P.backInt; key.color.set(P.keyColor); key.shadow.radius = P.shadowRadius;
  fill.intensity = P.fillInt; rim.intensity = P.rimInt; scene.environmentIntensity = P.envInt;
  renderer.toneMappingExposure = P.exposure;
}
