import * as THREE from 'three/webgpu';
import { pass, mrt, output, normalView, packNormalToRGB, unpackRGBToNormal, sample, screenUV, builtinAOContext, uniform, renderOutput } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ssao } from 'three/addons/tsl/display/SSAONode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { renderer, scene, camera, Q } from '../core/renderer.js';
import { P } from '../core/params.js';

// ---------------------------------------------------------------
// 후처리
//  (high) 노멀 프리패스 → SSAO가 간접광에만 들어가서 접촉부가 자연스럽게 어두워져요
//  MSAA 4x → 밝은 전구·열선만 은은한 bloom → 미니어처 느낌의 얕은 심도(DOF) → AgX 톤매핑
// ---------------------------------------------------------------
export const pipeline = new THREE.RenderPipeline(renderer);
export const postU = {
  focus: uniform(6), range: uniform(P.dofRange), bokeh: uniform(P.dofBokeh),
  bloomStrength: null, aoPass: null, bloomPass: null
};
export const FX = { ao: Q.ao, dof: Q.dof, bloom: !Q.direct };

const scenePass = pass(scene, camera, { samples: Q.msaa });
let prePass = null, aoPass = null;
if (Q.ao) {
  prePass = pass(scene, camera);
  prePass.name = 'normals';
  prePass.transparent = false;
  prePass.setMRT(mrt({ output: packNormalToRGB(normalView) }));
  prePass.getTexture('output').type = THREE.UnsignedByteType;
  const nrm = sample((uv) => unpackRGBToNormal(prePass.getTextureNode().sample(uv)));
  aoPass = ssao(prePass.getTextureNode('depth'), nrm, camera);
  aoPass.resolutionScale = 0.5;
  aoPass.radius.value = P.aoRadius;
  aoPass.intensity && (aoPass.intensity.value = P.aoIntensity);
  postU.aoPass = aoPass;
}

export function buildOutput() {
  if (Q.direct) return; // 휴대폰: 후처리 없음
  scenePass.contextNode = Q.ao && FX.ao ? builtinAOContext(aoPass.getTextureNode().sample(screenUV).r) : null;
  scenePass.needsUpdate = true;
  let col = scenePass.getTextureNode('output');
  if (FX.bloom) {
    const b = bloom(col, P.bloomStrength, P.bloomRadius, P.bloomThreshold);
    postU.bloomPass = b;
    col = col.add(b);
  }
  if (FX.dof) col = dof(col, scenePass.getViewZNode(), postU.focus, postU.range, postU.bokeh);
  pipeline.outputColorTransform = false;
  let out = renderOutput(col);
  if (Q.msaa === 0) out = fxaa(out);
  pipeline.outputNode = out;
  pipeline.needsUpdate = true;
}
buildOutput();

export function applyPost() {
  postU.range.value = P.dofRange; postU.bokeh.value = P.dofBokeh;
  if (postU.bloomPass) { postU.bloomPass.strength.value = P.bloomStrength; postU.bloomPass.radius.value = P.bloomRadius; postU.bloomPass.threshold.value = P.bloomThreshold; }
  if (aoPass) { aoPass.radius.value = P.aoRadius; if (aoPass.intensity) aoPass.intensity.value = P.aoIntensity; }
}
// 한 프레임을 다른 카메라로 찍어야 할 때(카드 이미지) 루프 안에서 실행해요.
// 루프 밖에서 그리면 같은 프레임 번호라 장면 패스가 다시 그려지지 않고 이전 화면이 찍혀요
export const hooks = { capture: null };
export function captureFrame(fn) { return new Promise((res) => { hooks.capture = () => res(fn()); }); }
export function render() {
  if (window.__wcSkipRender) return; // 영상 촬영 도구: 빨리 감기 구간에서 그리기만 건너뛰기
  if (hooks.capture) { const f = hooks.capture; hooks.capture = null; f(); return; }
  drawFrame();
}
export function drawFrame() { if (Q.direct) renderer.render(scene, camera); else pipeline.render(); }
