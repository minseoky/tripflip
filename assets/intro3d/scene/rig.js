// INTRO2 팔·손 리그 — 해부 상수 + 어깨→팔꿈치→손목 2관절 IK + 전완 회내/회외 + 손목 굴곡/편위 FK + 관절각 측정.
// 순수 함수(THREE 수학만). 브라우저(main.js)·node 검사(tools/intro3d/*.mjs) 가 같은 코드를 쓴다. 정본 식은 schema.md §4.3.
//
// 손 로컬 좌표(양손 공통, 오른손 좌표계): +Y 손가락 방향, +Z 손등, X = Y × Z.
//   오른손: +X = 새끼(척측) 쪽, 왼손: +X = 엄지(요측) 쪽. 메시는 '척측 좌표 u' 로 정의하고 x = s·u (s: 오른손 +1, 왼손 −1).
//   즉 왼손은 같은 해부 상수에서 '척측 방향'만 반대로 놓고 만든다 — 음수 스케일(미러 변환)은 어디에도 없다(det +1, 테스트로 고정).
import * as THREE from 'three';

export const DEG = Math.PI / 180;
export const sideSign = (handedness) => (handedness === 'left' ? -1 : 1);

// ---- 해부 상수(m, 도). 근거·출처는 schema.md §4.3 표 ----
export const ANAT = {
  upperArm: 0.29,          // 어깨 관절 → 팔꿈치(성인 평균 0.28–0.31)
  forearm: 0.25,           // 팔꿈치 → 손목 관절(0.24–0.27)
  palmLen: 0.091,          // 손목 관절 → 중지 MCP
  handBreadth: 0.084,      // MCP 높이 손바닥 너비(손 길이의 0.45)
  // 손가락: mcp = [u(척측+), y, z] 손 로컬, len = 근위·중위·말단 마디, r = 마디 반폭(가로), 세로는 FLAT 배
  fingers: {
    index: { mcp: [-0.0290, 0.0880, -0.0010], len: [0.040, 0.025, 0.019], r: [0.0094, 0.0084, 0.0075] },
    middle: { mcp: [-0.0095, 0.0910, -0.0010], len: [0.045, 0.029, 0.021], r: [0.0097, 0.0087, 0.0077] },
    ring: { mcp: [0.0100, 0.0885, -0.0010], len: [0.043, 0.028, 0.020], r: [0.0091, 0.0081, 0.0073] },
    pinky: { mcp: [0.0280, 0.0790, -0.0015], len: [0.033, 0.021, 0.018], r: [0.0079, 0.0071, 0.0065] },
  },
  // 엄지: cmc = 손목 쪽 안장관절(요측·손바닥 쪽), len = 중수골·근위·말단(겉으로 보이는 마디는 근위·말단 2개 — 중수골은 무지구 살에 묻힘)
  thumb: { cmc: [-0.0215, 0.0175, -0.0085], len: [0.043, 0.031, 0.025], r: [0.0135, 0.0105, 0.0095],
    radial0: 38, palmar0: 12, roll0: 62, rollFlex: 0.55, rollAbd: 0.25 },
  FLAT: 0.84,              // 손가락 단면 세로/가로
};

// ---- 관절 가동 범위(도). 근거: AAOS 정상 ROM(손목 굴곡 80·신전 70·요측 20·척측 30–35, 전완 회내·회외 80–90,
//      MCP 0–90, PIP 0–100(110), DIP 0–70(80), 엄지 MCP 0–50(55)·IP 0–80) 에서 "연출상 자연스러운" 쪽으로 조금 좁힘. schema.md §4.3 ----
export const LIMITS = {
  wristFlex: 70, wristExt: 60, wristUlnar: 35, wristRadial: 20,
  pron: 85, sup: 85,
  elbowMin: 5, elbowMax: 145,
  mcp: [0, 90], pip: [0, 110], dip: [0, 80], spread: [-15, 20],
  thumbAbd: [0, 70], thumbFlex: [-15, 50], thumbMcp: [0, 55], thumbIp: [0, 80],
  reachSlack: 0.002,      // 어깨-손목 거리가 팔 길이를 넘는 허용치(m) — 넘으면 IK 가 손목을 당긴다(위반)
};

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const basis = (X, Y, Z, p) => { const m = new THREE.Matrix4().makeBasis(X, Y, Z); m.setPosition(p); return m; };

// 2관절 IK: 어깨 S, 손목 목표 W, 팔꿈치 방향 힌트 pole(월드 방향). 반환 {E, W(실제), reachViolation(m)}
export function solveArm(S, W, pole) {
  const a = ANAT.upperArm, b = ANAT.forearm;
  const d0 = W.clone().sub(S);
  const dist = d0.length();
  const e = d0.clone().divideScalar(dist);
  const dMax = a + b - 1e-4, dMin = Math.abs(a - b) + 1e-4;
  const d = Math.min(Math.max(dist, dMin), dMax);
  const over = Math.max(dist - dMax, dMin - dist, 0);
  const x = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(a * a - x * x, 0));
  const pp = pole.clone().sub(e.clone().multiplyScalar(pole.dot(e))).normalize();
  const E = S.clone().add(e.clone().multiplyScalar(x)).add(pp.clone().multiplyScalar(h));
  const Wr = S.clone().add(e.clone().multiplyScalar(d));
  return { E, W: Wr, e, pp, reachViolation: over };
}

// 팔·손 전체 행렬. spec = {handedness, shoulder, wrist, pole, pron, flex, dev}(도). 반환 행렬은 모두 회전+이동(det +1).
export function armFrames(spec) {
  const s = sideSign(spec.handedness);
  const S = v3(spec.shoulder);
  const { E, W, e, pp, reachViolation } = solveArm(S, v3(spec.wrist), v3(spec.pole).normalize());
  const af = W.clone().sub(E).normalize();                 // 전완 축(팔꿈치 → 손목)
  const n = new THREE.Vector3().crossVectors(pp, e).normalize();  // 팔꿈치 굽힘 평면 법선(곧게 펴도 정의됨)
  const L = n.clone().multiplyScalar(s);                   // 중립(엄지 위) 자세의 손등 방향 = 바깥쪽
  const V = new THREE.Vector3().crossVectors(n, af);        // 회내 90°(손바닥 아래) 자세의 손등 방향
  const p = spec.pron * DEG;
  const Za = L.clone().multiplyScalar(Math.cos(p)).add(V.clone().multiplyScalar(Math.sin(p))).normalize();
  const Xa = new THREE.Vector3().crossVectors(af, Za);
  const A = basis(Xa, af, Za, W);                           // 전완 행렬(원점 = 손목 관절)
  // 손목: 편위(손등 축) 후 굴곡(새 가로축). 척측 = +s·X 쪽 → Rz(−s·dev), 굴곡(손바닥 쪽 −Z) → Rx(−flex)
  const R = new THREE.Matrix4().makeRotationZ(-s * spec.dev * DEG).multiply(new THREE.Matrix4().makeRotationX(-spec.flex * DEG));
  const H = A.clone().multiply(R);
  // 위팔 행렬: 원점 = 팔꿈치, +Y = 팔꿈치 → 어깨, Z = 전완 손등 방향을 직교화
  const Yu = S.clone().sub(E).normalize();
  const Xu = new THREE.Vector3().crossVectors(Yu, Za).normalize();
  const Zu = new THREE.Vector3().crossVectors(Xu, Yu);
  const U = basis(Xu, Yu, Zu, E);
  return { s, S, E, W, A, H, U, n, L, V, reachViolation };
}

// 렌더된 행렬에서 각도를 다시 잰다(트랙 값을 믿지 않는 독립 측정). 반환 도.
export function measureArm(fr) {
  const col = (m, i) => new THREE.Vector3().setFromMatrixColumn(m, i);
  const Xa = col(fr.A, 0), Ya = col(fr.A, 1), Za = col(fr.A, 2), Yh = col(fr.H, 1);
  const x = Yh.dot(Xa), y = Yh.dot(Ya), z = Yh.dot(Za);
  const flex = Math.asin(Math.max(-1, Math.min(1, -z))) / DEG;
  const dev = Math.atan2(fr.s * x, y) / DEG;
  const align = Math.acos(Math.max(-1, Math.min(1, y))) / DEG;   // 전완 축 ↔ 손바닥 축
  const pron = Math.atan2(Za.dot(fr.V), Za.dot(fr.L)) / DEG;
  const up = fr.S.clone().sub(fr.E).normalize(), fo = fr.W.clone().sub(fr.E).normalize();
  const elbow = 180 - Math.acos(Math.max(-1, Math.min(1, up.dot(fo)))) / DEG;
  const det = Math.min(fr.A.determinant(), fr.H.determinant(), fr.U.determinant());
  return { flex, dev, align, pron, elbow, reach: fr.reachViolation, det };
}

// 한 프레임의 관절 위반 목록(빈 배열 = 통과). pose = blendPose 결과(손가락 각).
export function limitViolations(m, pose) {
  const L = LIMITS, out = [];
  const fl = m.flex >= 0 ? m.flex / L.wristFlex : -m.flex / L.wristExt;
  const dv = m.dev >= 0 ? m.dev / L.wristUlnar : -m.dev / L.wristRadial;
  if (fl > 1) out.push(`wrist ${m.flex >= 0 ? 'flex' : 'ext'} ${m.flex.toFixed(1)}`);
  if (dv > 1) out.push(`wrist ${m.dev >= 0 ? 'ulnar' : 'radial'} ${m.dev.toFixed(1)}`);
  // 굴곡+편위 동시: 타원 원뿔(분회전 범위는 각 축 최대보다 좁다)
  if (fl * fl + dv * dv > 1.0001) out.push(`wrist combined ${Math.sqrt(fl * fl + dv * dv).toFixed(3)}`);
  if (m.pron > L.pron || m.pron < -L.sup) out.push(`forearm pron ${m.pron.toFixed(1)}`);
  if (m.elbow < L.elbowMin || m.elbow > L.elbowMax) out.push(`elbow ${m.elbow.toFixed(1)}`);
  if (m.reach > L.reachSlack) out.push(`reach +${(m.reach * 1000).toFixed(1)}mm`);
  if (Math.abs(m.det - 1) > 1e-6) out.push(`det ${m.det}`);
  if (pose) {
    for (const f of ['index', 'middle', 'ring', 'pinky']) {
      const [mcp, pip, dip, sp] = pose[f];
      const chk = (v, [lo, hi], nm) => { if (v < lo - 1e-9 || v > hi + 1e-9) out.push(`${f} ${nm} ${v.toFixed(1)}`); };
      chk(mcp, L.mcp, 'mcp'); chk(pip, L.pip, 'pip'); chk(dip, L.dip, 'dip'); chk(sp, L.spread, 'spread');
    }
    const [abd, tf, tm, ti] = pose.thumb;
    const chk = (v, [lo, hi], nm) => { if (v < lo - 1e-9 || v > hi + 1e-9) out.push(`thumb ${nm} ${v.toFixed(1)}`); };
    chk(abd, L.thumbAbd, 'abd'); chk(tf, L.thumbFlex, 'flex'); chk(tm, L.thumbMcp, 'mcp'); chk(ti, L.thumbIp, 'ip');
  }
  return out;
}

// 카메라(main.js 와 검사 도구가 공유). evalP(name,f) = 트랙 평가, hh = 손떨림 합, aspect = w/h
export function placeCamera(camera, evalP, hh, f, width, height) {
  const pos = evalP('cam.pos', f), tgt = evalP('cam.target', f), fov = evalP('cam.fov', f), roll = evalP('cam.roll', f), ortho = evalP('cam.ortho', f);
  const he = evalP('cam.shake', f);
  camera.position.set(pos[0] + (hh.x || 0) * he, pos[1] + (hh.y || 0) * he, pos[2] + (hh.z || 0) * he);
  camera.up.set(0, 1, 0);
  camera.lookAt(tgt[0], tgt[1], tgt[2]);
  camera.rotateY((hh.yaw || 0) * he * DEG);
  camera.rotateX((hh.pitch || 0) * he * DEG);
  camera.rotateZ((roll + (hh.roll || 0) * he) * DEG);
  camera.fov = fov;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  if (ortho > 0) {
    const dist = Math.hypot(tgt[0] - pos[0], tgt[1] - pos[1], tgt[2] - pos[2]);
    const hy = dist * Math.tan(fov * DEG / 2), hx = hy * width / height;
    const O = new THREE.Matrix4().makeOrthographic(-hx, hx, hy, -hy, 0.05, 30);
    const Pm = camera.projectionMatrix.clone();
    for (let i = 0; i < 16; i++) Pm.elements[i] = Pm.elements[i] * (1 - ortho) + O.elements[i] * ortho;
    camera.projectionMatrix.copy(Pm);
    camera.projectionMatrixInverse.copy(Pm).invert();
  }
  return { ortho, pos, tgt };
}
