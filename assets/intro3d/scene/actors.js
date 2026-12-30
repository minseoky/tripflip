// INTRO2 손 상태(순수): timeline 의 손 정의(hands[])와 트랙에서 프레임 f 의 팔·손 행렬·포즈를 만든다.
// main.js(렌더)·tools/intro3d/*.mjs(관절각·충돌·좌우 검사)가 같은 함수를 쓴다 — 검사 대상과 렌더 대상이 어긋나지 않게.
import * as THREE from 'three';
import { evalTrack, handheld } from './timeline.js';
import { armFrames, measureArm, limitViolations, sideSign } from './rig.js';
import { blendPose, buildHand, handCapsules } from './hand.js';

export function handDefs(tl) { return tl.hands; }

const has = (tl, n) => !!tl.tracks[n];

// 손 hd 의 프레임 f 사양(정렬 오프셋 off: 손목 목표에 더할 Vector3 또는 null)
export function handSpecAt(tl, hd, f, off = null) {
  const P = (n) => evalTrack(tl.tracks[`${hd.prefix}.${n}`], f);
  let wrist = P('wrist').slice();
  if (has(tl, `${hd.prefix}.tremor`)) {
    const te = P('tremor'), tr = handheld(tl.handTremor, f, tl.meta.fps);
    wrist = [wrist[0] + (tr.x || 0) * te, wrist[1] + (tr.y || 0) * te, wrist[2] + (tr.z || 0) * te];
  }
  if (off) wrist = [wrist[0] + off.x, wrist[1] + off.y, wrist[2] + off.z];
  return {
    handedness: hd.handedness,
    shoulder: P('shoulder'), wrist, pole: P('pole'),
    pron: P('pron'), flex: P('flex'), dev: P('dev'),
    pose: blendPose(tl.handPoses.map((p) => p.fingers), P('pose')),
  };
}

export function handVisible(tl, hd, f) { return evalTrack(tl.tracks[`${hd.prefix}.visible`], f) > 0.5; }

// 프레임·포즈 → 행렬·측정·위반·메시
export function solveHand(tl, hd, f, off = null, withMesh = true) {
  const spec = handSpecAt(tl, hd, f, off);
  const fr = armFrames(spec);
  const m = measureArm(fr);
  const viol = limitViolations(m, spec.pose);
  const delays = hd.melt ? tl.melt.delays : null;
  const data = withMesh ? buildHand({ H: fr.H, A: fr.A, U: fr.U, E: fr.E, S: fr.S, pose: spec.pose, delays, s: fr.s }, tl.meta.seed + (hd.id === 'L' ? 7 : 0)) : null;
  return { spec, fr, m, viol, data, caps: () => handCapsules(fr.H, spec.pose, fr.s) };
}

// 집기 정렬(오른손 R): attachFrame 의 지문 중점이 캔디 정지 위치와 겹치도록 손목 목표에 더할 오프셋
// INTRO3A: attachFrame 인자(캔디 여러 알 — tl.candies[]). 생략하면 tl.candy.attachFrame(INTRO2 그대로)
export function pinchOffset(tl, candyRest, attachFrame = tl.candy.attachFrame) {
  const hd = tl.hands.find((h) => h.id === 'R');
  // 손목을 옮기면 IK 로 팔 자세가 조금 바뀌므로 고정점 반복(6회면 0.01 mm 아래로 수렴)
  const off = new THREE.Vector3();
  for (let k = 0; k < 6; k++) {
    const st = solveHand(tl, hd, attachFrame, off);
    off.add(new THREE.Vector3(...candyRest).sub(st.data.pinchPad));
  }
  return off;
}

// 왼손처럼 책상에 놓인 손: 손(팔 제외) 정점 최저점이 restOn.y + gap 에 오도록 하는 y 오프셋(시작 프레임에서 한 번)
export function restOffset(tl, hd) {
  if (!hd.restOn) return null;
  const off = new THREE.Vector3();
  for (let k = 0; k < 6; k++) {
    const st = solveHand(tl, hd, hd.restOn.frame, off);
    let minY = Infinity;
    for (let i = 0; i < st.data.tip.length; i++) if (st.data.tip[i] > -1.5) minY = Math.min(minY, st.data.pos[3 * i + 1]);
    // 충돌 캡슐(collision_check 와 같은 모델)의 아랫면도 책상 위에 — 메시와 캡슐 중 낮은 쪽 기준(보수적)
    for (const c of st.caps()) minY = Math.min(minY, Math.min(c.a.y, c.b.y) - c.r);
    off.y += hd.restOn.y + (hd.restOn.gap ?? 0.0002) - minY;
  }
  return off;
}

// INTRO3A: 캔디 목록 — tl.candies[](C3 세 알) 가 있으면 그것, 없으면 INTRO2 의 tl.candy 한 알
export function candyList(tl) { return tl.candies || [tl.candy]; }

export { sideSign };
