import * as THREE from 'three/webgpu';
import { camera } from '../core/renderer.js';
import { P } from '../core/params.js';
import { reduceMotion } from '../core/env.js';

// ---------------------------------------------------------------
// 반응형 카메라
//  각 장면은 "무엇을(중심·반지름) 어떤 각도로(pitch·yaw) 볼지"만 정해요.
//  실제 거리는 화면 비율과 UI가 비워 둔 영역(free rect)에 맞춰 매 프레임 계산해서
//  세로 모바일·가로 PC·릴스 9:16 어디서든 쿠키가 같은 비중으로 보이게 해요.
// ---------------------------------------------------------------
export const VIEWS = {
  shape: { t: [0, 0.2, -0.1], r: 1.98, pitch: 54, yaw: 0 },
  carry: { t: [0,0.7,-1.6], r: 2.82, pitch: 27, yaw: -4 },
  write: { t: [0, 0.1, 0.02], r: 1.68, pitch: 74, yaw: 0 },
  letter: { t: [0, 0.22, -0.1], r: 1.9, pitch: 48, yaw: -7 },
  oven: { t: [0, 2.05, -6.4], r: 3.14, pitch: 10, yaw: 0, fo: -1.1 },
  bake: { t: [0, 1.5, -6.3], r: 3.06, pitch: 13, yaw: 0, fo: -0.6 },
  done: { t: [0, 0.3, -0.2], r: 1.99, pitch: 55, yaw: 3 },
  cool: { t: [0, 0.18, -0.05], r: 1.96, pitch: 53, yaw: 0 },
  crack: { t: [0, 0.2, -0.05], r: 1.96, pitch: 54, yaw: 0 },
  open: { t: [0, 0.6, 0.05], r: 1.95, pitch: 41, yaw: 0 }
};
const cur = { t: new THREE.Vector3(0, 0.16, 0), r: 1.72, pitch: 50, yaw: 0, fo: 0 };
const goal = { t: new THREE.Vector3(0, 0.16, 0), r: 1.72, pitch: 50, yaw: 0, fo: 0 };
export const rig = { free: { x: 0, y: 0, w: 1, h: 1 }, freeGoal: { x: 0, y: 0, w: 1, h: 1 }, W: 1, H: 1, shake: 0, focus: 6, name: 'shape' };

export function view(name, snap = false) {
  const v = VIEWS[name]; rig.name = name;
  goal.t.fromArray(v.t); goal.r = v.r; goal.pitch = v.pitch; goal.yaw = v.yaw; goal.fo = v.fo || 0;
  if (snap) { cur.t.copy(goal.t); cur.r = goal.r; cur.pitch = goal.pitch; cur.yaw = goal.yaw; cur.fo = goal.fo; Object.assign(rig.free, rig.freeGoal); }
}
export function setFree(rect, W, H, snap = false) {
  Object.assign(rig.freeGoal, rect); rig.W = W; rig.H = H;
  if (snap) Object.assign(rig.free, rect);
}
const D2R = Math.PI / 180;
export function updateCamera(dt, t) {
  const f = 1 - Math.exp(-dt * 3.2), ff = 1 - Math.exp(-dt * 7);
  cur.t.lerp(goal.t, f); cur.r += (goal.r - cur.r) * f; cur.pitch += (goal.pitch - cur.pitch) * f; cur.yaw += (goal.yaw - cur.yaw) * f; cur.fo += (goal.fo - cur.fo) * f;
  for (const k of ['x', 'y', 'w', 'h']) rig.free[k] += (rig.freeGoal[k] - rig.free[k]) * ff;
  const { W, H, free } = rig;
  camera.fov = P.fov; camera.aspect = W / H;
  // UI가 가리지 않는 영역의 가운데에 초점이 오도록 화면 중심을 옮겨요
  const cx = free.x + free.w / 2, cy = free.y + free.h / 2;
  camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
  camera.updateProjectionMatrix();
  const tv = Math.tan(P.fov * D2R / 2);
  const halfV = Math.atan(tv * free.h / H), halfH = Math.atan(tv * (W / H) * free.w / W);
  // 가로 화면은 조금 물러나서 부엌 공간이 함께 보이게
  const landK = W / H > 1.05 ? 1.28 : 1;
  const dist = cur.r * P.camDist * landK / Math.sin(Math.min(halfV, halfH));
  const sway = reduceMotion || rig.name === "write" ? 0 : Math.sin(t * 0.21) * 1.2 + Math.sin(t * 0.13) * 0.6;
  const yaw = (cur.yaw + sway) * D2R, pitch = cur.pitch * D2R;
  camera.position.set(cur.t.x + Math.sin(yaw) * Math.cos(pitch) * dist, cur.t.y + Math.sin(pitch) * dist, cur.t.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  camera.lookAt(cur.t);
  if (rig.shake > 0) {
    rig.shake = Math.max(0, rig.shake - dt * 3);
    const s = rig.shake * rig.shake * 0.02 * dist;
    camera.position.x += Math.sin(t * 71) * s; camera.position.y += Math.sin(t * 53 + 1) * s;
  }
  rig.focus = dist + cur.fo; rig.dist = dist;
  camera.far = Math.max(60, dist * 6); camera.updateProjectionMatrix();
}
