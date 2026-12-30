// INTRO1 진입점 — createIntro(canvas, timeline, {width, height}) → { renderFrame(n), stateAt(n), exportGLB(), audit() }.
// renderFrame(n) 은 n(과 timeline·해상도)만으로 결정되는 순수 함수다: 실시간 시계·Math.random 없음, 이전 프레임 상태 없음
// (잔상도 n-3·n-6 을 다시 그려 만든다).
import * as THREE from 'three';
import { evalTrack, handheld, flickerGain } from './timeline.js';
import { makeGlobals, makeMaterial, linear } from './materials.js';
import { buildRoom, COL } from './room.js';
import { buildHand, handMatrix, blendPose, meltDeformJS, meltMaskJS } from './hand.js';
import { Post } from './post.js';

const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

export function createIntro(canvas, tl, { width, height, ss = 1.5 }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.autoClear = true;
  const seed = tl.meta.seed;
  const G = makeGlobals();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const objs = buildRoom(G, seed);
  const byId = {};
  for (const o of objs) { scene.add(o); byId[o.userData.id] = o; }

  // 손 메시(매 프레임 속성 교체)
  const handMat = makeMaterial(G, { color: 0xffffff, isHand: true, side: THREE.DoubleSide });
  const hand = new THREE.Mesh(new THREE.BufferGeometry(), handMat);
  hand.frustumCulled = false;
  hand.name = 'hand';
  scene.add(hand);

  // 물방울(손끝에서 맺혀 떨어짐)
  const drops = tl.drips.map((d, i) => {
    const g = new THREE.IcosahedronGeometry(0.0062, 0);
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(1), 3));
    const m = new THREE.Mesh(g, makeMaterial(G, { color: 0xffffff, side: THREE.DoubleSide }));
    m.name = 'drop_' + i;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  });

  const debugHidden = new Set(), debugShadowHidden = new Set();
  const camera = new THREE.PerspectiveCamera(50, width / height, 0.03, 30);
  const lightCam = new THREE.PerspectiveCamera(140, 1, 0.3, 8);
  const S = tl.scene;
  lightCam.position.set(...S.light.pos);
  lightCam.up.set(0, 0, -1);
  lightCam.lookAt(S.light.pos[0], 0, S.light.pos[2]);
  lightCam.updateMatrixWorld();
  lightCam.updateProjectionMatrix();
  // 그림자: 깊이 텍스처 + 비교 샘플러(하드웨어 쌍선형 PCF)
  const shadowRT = new THREE.WebGLRenderTarget(2048, 2048, { depthBuffer: true });
  shadowRT.depthTexture = new THREE.DepthTexture(2048, 2048);
  shadowRT.depthTexture.compareFunction = THREE.LessEqualCompare;
  shadowRT.depthTexture.minFilter = THREE.LinearFilter;
  shadowRT.depthTexture.magFilter = THREE.LinearFilter;
  G.uShadowMap.value = shadowRT.depthTexture;
  G.uShadowMatrix.value.multiplyMatrices(lightCam.projectionMatrix, lightCam.matrixWorldInverse);
  G.uLightPos.value.set(...S.light.pos);
  G.uLightAtt.value = S.light.att;
  G.uAmbSky.value.copy(linear(S.ambient.sky)).multiplyScalar(S.ambient.k);
  G.uAmbGround.value.copy(linear(S.ambient.ground)).multiplyScalar(S.ambient.k);
  G.uFillDir.value.set(...S.fill.dir).normalize();
  G.uFillColor.value.copy(linear(S.fill.color)).multiplyScalar(S.fill.k);
  G.uFogColor.value.copy(linear(S.fog.color));
  const lightBase = linear(S.light.color);

  const post = new Post(renderer, width, height, ss);  // ss: 장면 슈퍼샘플 배율(얇은 형상 반짝임 억제)
  const P = (name, f) => evalTrack(tl.tracks[name], f);
  const fps = tl.meta.fps;

  // ---- 손 상태(순수) ----
  function handState(f) {
    let wrist = P('hand.wrist', f).slice();
    const tr = handheld(tl.handTremor, f, fps), te = P('hand.tremor', f);
    wrist = [wrist[0] + (tr.x || 0) * te, wrist[1] + (tr.y || 0) * te, wrist[2] + (tr.z || 0) * te];
    const H = handMatrix(wrist, P('hand.fwd', f), P('hand.dorsal', f));
    const pose = blendPose(tl.handPoses.map((p) => p.fingers), P('hand.pose', f));
    return { H, pose, delays: tl.melt.delays, armDir: P('hand.arm', f) };
  }
  // 집기 정렬: align 구간에서는 attach 프레임의 집는 점이 캔디 위치와 정확히 겹치도록 손목을 평행이동
  const align = tl.candy.align;
  let alignDelta = null;
  function alignOffset(f) {
    if (f < align.range[0] || f > align.range[1]) return null;
    if (!alignDelta) {
      const st = handState(tl.candy.attachFrame);
      const hd = buildHand(st, seed);
      const rest = byId[tl.candy.id].userData.rest;
      alignDelta = new THREE.Vector3(rest[0], rest[1], rest[2]).sub(hd.pinchPad);
    }
    return alignDelta;
  }
  function handAt(f) {
    const st = handState(f);
    const d = alignOffset(f);
    if (d) { st.H = st.H.clone(); st.H.elements[12] += d.x; st.H.elements[13] += d.y; st.H.elements[14] += d.z; }
    return { st, data: buildHand(st, seed) };
  }

  function setHandGeometry(data) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(data.col, 3));
    g.setAttribute('aTip', new THREE.Float32BufferAttribute(data.tip, 1));
    g.setAttribute('aAxis', new THREE.Float32BufferAttribute(data.axis, 3));
    g.setAttribute('aStrand', new THREE.Float32BufferAttribute(data.strand, 1));
    g.setAttribute('aLow', new THREE.Float32BufferAttribute(data.low, 1));
    g.setAttribute('aDelay', new THREE.Float32BufferAttribute(data.delay, 1));
    hand.geometry.dispose();
    hand.geometry = g;
  }

  // ---- 장면 상태 적용(f 는 정수 또는 잔상용 정수) ----
  // ghost: 잔상 렌더 — 형광등 flicker 이득을 빼서 깜빡임이 3·6프레임 뒤 메아리로 번지지 않게(r5 결함: 318)
  function apply(f, ghost = false) {
    // 카메라
    const pos = P('cam.pos', f), tgt = P('cam.target', f), fov = P('cam.fov', f), roll = P('cam.roll', f), ortho = P('cam.ortho', f);
    const hh = handheld(tl.handheld, f, fps), he = P('cam.shake', f);
    camera.position.set(pos[0] + (hh.x || 0) * he, pos[1] + (hh.y || 0) * he, pos[2] + (hh.z || 0) * he);
    camera.up.set(0, 1, 0);
    camera.lookAt(tgt[0], tgt[1], tgt[2]);
    const D = Math.PI / 180;
    camera.rotateY((hh.yaw || 0) * he * D);
    camera.rotateX((hh.pitch || 0) * he * D);
    camera.rotateZ((roll + (hh.roll || 0) * he) * D);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (ortho > 0) {
      const dist = Math.hypot(tgt[0] - pos[0], tgt[1] - pos[1], tgt[2] - pos[2]);
      const hy = dist * Math.tan(fov * D / 2), hx = hy * width / height;
      const O = new THREE.Matrix4().makeOrthographic(-hx, hx, hy, -hy, 0.05, 30);
      const Pm = camera.projectionMatrix.clone();
      for (let i = 0; i < 16; i++) Pm.elements[i] = Pm.elements[i] * (1 - ortho) + O.elements[i] * ortho;
      camera.projectionMatrix.copy(Pm);
      camera.projectionMatrixInverse.copy(Pm).invert();
    }
    // 조명·안개·셰이딩
    const gain = ghost ? 1 : flickerGain(tl, f);
    const li = P('light.intensity', f) * gain;
    G.uLightColor.value.copy(lightBase).multiplyScalar(li);
    G.uFrame.value = f;
    G.uFogDensity.value = P('fog.density', f);
    G.uShadeSteps.value = P('shade.steps', f);
    G.uWarp.value.set(P('room.stretchZ', f), P('room.stretchY', f), P('room.twist', f), P('room.wobble', f));
    G.uMelt.value = P('hand.melt', f);
    G.uDripLen.value = P('hand.dripLen', f);
    G.uNeon.value = P('hand.neon', f);
    G.uFlatLight.value = P('light.flat', f);
    G.uShadowK.value = P('light.shadowK', f);
    G.uFlatGain.value = P('light.flatGain', f);
    // 천장(+형광등 갓·관)은 S4 에서 사라진다(직교 투영에서 카메라와 장면 사이를 가리므로)
    const ca = P('ceiling.alpha', f);
    byId.chair.visible = P('chair.visible', f) > 0.5;
    for (const id of ['ceiling', 'lamp_housing', 'lamp_tube', 'outside', 'wall_back']) {
      const o = byId[id], u = o.material.userData.local;
      u.uAlpha.value = ca;
      o.material.transparent = ca < 0.999;
      o.material.depthWrite = ca >= 0.999;
      o.visible = ca > 0.001;
    }
    byId.lamp_tube.material.userData.local.uColor.value.copy(linear(COL.tube)).multiplyScalar(0.6 + 1.6 * li / tl.scene.light.nominal);

    // 접힘
    const fa = P('fold.amount', f);
    const foldOf = {};
    for (const fo of tl.fold) {
      const k = smooth(0, 1, (fa - fo.delay) / fo.span);
      foldOf[fo.id] = { k, angle: fo.angle * D, center: fo.center || byId[fo.id].userData.center };
    }
    for (const o of objs) {
      const id = o.userData.foldWith || o.userData.id;
      const fd = foldOf[id];
      const u = o.material.userData.local;
      if (fd) { u.uFold.value = fd.k; u.uFoldAngle.value = fd.angle; u.uFoldCenter.value.set(...fd.center); }
      else u.uFold.value = 0;
    }
    // 포털·마커·휴대폰
    const glow = P('portal.glow', f);
    const neon = byId.portal_neon.material.userData.local;
    neon.uAlpha.value = Math.min(glow * 1.6, 1);
    neon.uColor.value.set(1, 1, 1).multiplyScalar(0.5 + 2.2 * glow);
    byId.portal_neon.visible = glow > 0.0005;
    const pg = byId.portal_glass.material.userData.local;
    pg.uAlpha.value = Math.min(glow * 1.3, 1);
    pg.uColor.value.copy(linear(tl.scene.portalColor)).multiplyScalar(0.35 + 1.4 * glow);
    byId.portal_glass.visible = glow > 0.0005;
    const ce = P('carpet.extend', f);
    byId.carpet.visible = ce > 0.0005;
    byId.carpet.scale.set(1, 1, Math.max(ce, 1e-4));
    const form = P('marker.form', f);
    const mk = byId.moog_marker;
    const my = smooth(0.3, 1.0, form);
    mk.visible = my > 0.0005;
    mk.scale.set(0.35 + 0.65 * my, Math.max(my, 1e-4), 0.35 + 0.65 * my);
    mk.material.userData.local.uColor.value.copy(linear(COL.marker));
    const pd = byId.puddle;
    const pr = smooth(0.0, 0.35, form);
    pd.visible = pr > 0.0005;
    pd.scale.set(pr * 1.6, 1, pr * 0.8);
    pd.material.userData.local.uAlpha.value = Math.min(pr * 1.5, 1);
    pd.material.userData.local.uColor.value.copy(linear(0x1aa0c8)).lerp(linear(0x34f0ff), smooth(0.4, 1.0, form)).multiplyScalar(0.8);  // 웅덩이는 밝은 시안 고리로 남아 어두운 마커 실루엣을 받친다
    const pgw = P('phone.glow', f);
    byId.phone_screen.material.userData.local.uColor.value.copy(linear(COL.screen)).lerp(linear(0x9cc2e6).multiplyScalar(1.3), pgw);

    // 손
    const hv = P('hand.visible', f) > 0.5;
    hand.visible = hv;
    let hd = null;
    if (hv) { hd = handAt(f).data; setHandGeometry(hd); }
    // 캔디
    const cp = byId[tl.candy.id];
    const attach = f >= tl.candy.attachFrame;
    cp.visible = f < tl.candy.hideFrame;
    if (attach && hv) {
      const ha = handAt(tl.candy.attachFrame).st.H.clone();
      const hf = handAt(f).st.H.clone();
      // handAt 이 이미 정렬(alignOffset)을 반영하므로 행렬끼리 상대 변환
      const rel = hf.multiply(ha.invert());
      const restM = new THREE.Matrix4().compose(new THREE.Vector3(...cp.userData.rest), new THREE.Quaternion().setFromEuler(new THREE.Euler(...cp.userData.restRot)), new THREE.Vector3(1, 1, 1));
      const m = rel.multiply(restM);
      m.decompose(cp.position, cp.quaternion, cp.scale);
    } else {
      cp.position.set(...cp.userData.rest);
      cp.rotation.set(...cp.userData.restRot);
    }
    // 물방울
    const g = 9.81, dt = 1 / fps;
    tl.drips.forEach((dp, i) => {
      const m = drops[i];
      const grow = dp.grow;
      if (!hv || f < dp.frame - grow) { m.visible = false; return; }
      const tf = Math.min(f, dp.frame);
      const hs = handAt(tf).data.tipInfos[dp.finger];
      const melt = P('hand.melt', tf), dl = P('hand.dripLen', tf);
      const p = meltDeformJS([hs.p.x, hs.p.y, hs.p.z], [hs.axis.x, hs.axis.y, hs.axis.z], 1.0, hs.strand, hs.low, tl.melt.delays[dp.finger], melt, dl);
      const age = (f - dp.frame) * dt;
      const s = f < dp.frame ? smooth(0, 1, (f - (dp.frame - grow)) / grow) : 1;
      const vy = age > 0 ? g * age : 0;
      const y = p[1] - 0.008 * s - (age > 0 ? 0.5 * g * age * age : 0);
      m.visible = y > -1.0;
      m.position.set(p[0], y, p[2]);
      m.scale.set(s * 0.9, s * (1.0 + Math.min(vy * 0.35, 0.8)), s * 0.9);
      const u = m.material.userData.local;
      u.uColor.value.copy(linear(dp.color)).multiplyScalar(0.9);
      u.uEmissive.value.copy(linear(dp.color)).multiplyScalar(0.3 * P('hand.neon', tf));
    });
    return { hd };
  }

  function renderScene(target) {
    // 그림자 패스(깊이 = 광원 거리)
    const saved = [];
    scene.traverse((o) => { if (o.isMesh) { saved.push([o, o.material]); o.material = o.material.userData.depth; } });
    const tr = [];
    renderer.setRenderTarget(shadowRT);
    G.uShadowOn.value = 0;
    // 투명 메시(포털·웅덩이)·무조명 메시(광원 관·바깥)·천장은 그림자를 드리우지 않는다
    for (const [o, m] of saved) if (m.transparent || m.userData.base.unlit || m.userData.base.noShadow) { tr.push([o, o.visible]); o.visible = false; }
    if (debugShadowHidden.has('hand')) { tr.push([hand, hand.visible]); hand.visible = false; }
    renderer.clear();
    renderer.render(scene, lightCam);
    for (const [o, v] of tr) o.visible = v;
    for (const [o, m] of saved) o.material = m;
    G.uShadowOn.value = 1;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  }

  function postParams(f) {
    return {
      exposure: P('post.exposure', f), sat: P('post.sat', f), ca: P('post.ca', f), lens: P('post.lens', f),
      ghost: P('post.ghost', f), vignette: P('post.vignette', f), split: P('post.split', f), hue: P('post.hue', f),
      bloom: P('post.bloom', f), bloomThresh: tl.post.bloomThresh, contrast: P('post.contrast', f), tint: P('post.tint', f),
      gridW: P('post.grid', f), palMix: P('post.palMix', f), dither: P('post.dither', f),
    };
  }

  function renderFrame(n) {
    const pp = postParams(n);
    const useGhost = pp.ghost > 0.001;
    if (useGhost) {
      const [o1, o2] = tl.post.ghostOffsets;
      apply(Math.max(n - o1, 0), true); renderScene(post.g1);
      apply(Math.max(n - o2, 0), true); renderScene(post.g2);
    }
    apply(n);
    // 디버그 숨김(probe_culprit 전용) — 렌더 뒤 원래 가시성으로 복원
    const dbgSaved = [];
    for (const id of debugHidden) {
      const list = byId[id] ? [byId[id]] : id === 'hand' ? [hand] : id === 'drops' ? drops : [];
      for (const o of list) { dbgSaved.push([o, o.visible]); o.visible = false; }
    }
    renderScene(post.main);
    for (const [o, v] of dbgSaved) o.visible = v;
    post.run(pp, useGhost);
    return { frame: n };
  }

  // ⑥ 변형 감사: 손 삼각형의 변 길이 늘어남(녹기 전 대비)·NaN·가는 조각을 JS 미러 식(meltDeformJS)으로 계산
  function auditData(data, melt, dl) {
    const n = data.pos.length / 3;
    let maxRatio = 1, maxEdge = 0, nan = 0, maxMask = 0, slivers = 0, maxAxisDist = 0;
    const def = [];
    for (let i = 0; i < n; i++) {
      const p = [data.pos[3 * i], data.pos[3 * i + 1], data.pos[3 * i + 2]];
      const ax = [data.axis[3 * i], data.axis[3 * i + 1], data.axis[3 * i + 2]];
      const q = meltDeformJS(p, ax, data.tip[i], data.strand[i], data.low[i], data.delay[i], melt, dl);
      if (!q.every(Number.isFinite)) nan++;
      if (data.tip[i] > -1.5) maxAxisDist = Math.max(maxAxisDist, Math.hypot(p[0] - ax[0], p[1] - ax[1], p[2] - ax[2]));  // 떠 있는 조각 검출(팔·소매 제외)
      maxMask = Math.max(maxMask, meltMaskJS(data.tip[i], data.delay[i], melt));
      def.push(q);
    }
    const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    for (let t = 0; t < n; t += 3) {
      const P0 = [0, 1, 2].map((k) => [data.pos[3 * (t + k)], data.pos[3 * (t + k) + 1], data.pos[3 * (t + k) + 2]]);
      const Q = [def[t], def[t + 1], def[t + 2]];
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
        const l0 = len(P0[a], P0[b]), l1 = len(Q[a], Q[b]);
        if (l0 > 1e-6) maxRatio = Math.max(maxRatio, l1 / l0);
        maxEdge = Math.max(maxEdge, l1);
      }
      // 가는 조각(넓이/둘레² < 0.004, 정삼각형은 0.048) — 플랫 셰이딩 반짝임 위험 지표
      const e1 = [Q[1][0] - Q[0][0], Q[1][1] - Q[0][1], Q[1][2] - Q[0][2]], e2 = [Q[2][0] - Q[0][0], Q[2][1] - Q[0][1], Q[2][2] - Q[0][2]];
      const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const area = 0.5 * Math.hypot(...cr);
      const per = len(Q[0], Q[1]) + len(Q[1], Q[2]) + len(Q[2], Q[0]);
      if (per > 0.01 && area / (per * per) < 0.004) slivers++;
    }
    return { melt, dripLen: dl, maxMask, maxRatio: +maxRatio.toFixed(3), maxEdge: +maxEdge.toFixed(4), maxAxisDist: +maxAxisDist.toFixed(4), nan, slivers, tris: n / 3 };
  }
  function audit(frames) {
    return frames.map((f) => {
      if (P('hand.visible', f) <= 0.5) return { frame: f, hand: false };
      return { frame: f, hand: true, ...auditData(handAt(f).data, P('hand.melt', f), P('hand.dripLen', f)) };
    });
  }
  // 파라미터 범위 시험: S3 포즈 고정, melt 0..1 × dripLen 0..0.5(타임라인 최대 0.26 의 약 2배)
  function auditRange(frame = 300) {
    const data = handAt(frame).data, rows = [];
    for (let m = 0; m <= 1.0001; m += 0.1) for (const dl of [0, 0.1, 0.2, 0.3, 0.4, 0.5]) rows.push(auditData(data, +m.toFixed(2), dl));
    return rows;
  }

  // 카메라 상태(⑤ 지표용 — 손떨림 포함 실제 위치)
  function cameraAt(f) {
    apply(f);
    return { pos: camera.position.toArray(), quat: camera.quaternion.toArray(), fov: camera.fov };
  }

  async function exportGLB() {
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    const exp = new GLTFExporter();
    const toStd = (o) => {
      const base = o.material.userData.base || {};
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0, color: new THREE.Color(base.color ?? 0xffffff) });
      if (base.emissive != null) { m.emissive = new THREE.Color(base.emissive); m.emissiveIntensity = base.emissiveK ?? 1; }
      if (base.unlit) { m.emissive = new THREE.Color(base.color ?? 0xffffff); m.color = new THREE.Color(0x000000); }
      const c = new THREE.Mesh(o.geometry.clone(), m);
      c.name = o.name;
      c.position.copy(o.position); c.quaternion.copy(o.quaternion); c.scale.copy(o.scale);
      c.userData = { id: o.userData.id, foldable: !!o.userData.foldable, foldCenter: o.userData.center || null, unlit: !!base.unlit, transparent: !!base.transparent };
      return c;
    };
    apply(0);
    const roomScene = new THREE.Scene();
    for (const o of objs) {
      if (o.userData.id === 'moog_marker' || o.userData.id === 'puddle') { const c = toStd(o); c.scale.set(1, 1, 1); roomScene.add(c); continue; }
      roomScene.add(toStd(o));
    }
    const handScene = new THREE.Scene();
    const rest = buildHand({ H: new THREE.Matrix4(), armDir: null, pose: blendPose(tl.handPoses.map((p) => p.fingers), tl.handRestPose), delays: tl.melt.delays }, seed);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(rest.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(rest.col, 3));
    g.setAttribute('_tip', new THREE.Float32BufferAttribute(rest.tip, 1));
    g.setAttribute('_strand', new THREE.Float32BufferAttribute(rest.strand, 1));
    g.setAttribute('_delay', new THREE.Float32BufferAttribute(rest.delay, 1));
    const hm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 }));
    hm.name = 'hand_rest';
    handScene.add(hm);
    const bin = async (sc) => new Uint8Array(await exp.parseAsync(sc, { binary: true }));
    const b2s = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
    return { room: b2s(await bin(roomScene)), hand: b2s(await bin(handScene)) };
  }

  return { renderFrame, audit, auditRange, cameraAt, exportGLB, debug: { byId, hand, drops, scene, hidden: debugHidden, shadowHidden: debugShadowHidden,
    rayInfo: (n, px, py) => {
      apply(n);
      const rc = new THREE.Raycaster();
      // 원근↔직교 보간 투영에서도 맞도록 near/far 두 점을 역투영해 광선을 만든다
      const nx = px / width * 2 - 1, ny = -(py / height * 2 - 1);
      const o0 = new THREE.Vector3(nx, ny, -1).unproject(camera), o1 = new THREE.Vector3(nx, ny, 1).unproject(camera);
      rc.set(o0, o1.sub(o0).normalize());
      const hits = rc.intersectObjects(objs.filter((o) => o.visible), false);
      if (!hits.length) return null;
      const P = hits[0].point;
      const toL = (v) => { const q = new THREE.Vector4(v.x, v.y, v.z, 1).applyMatrix4(G.uShadowMatrix.value); return [q.x / q.w * 0.5 + 0.5, q.y / q.w * 0.5 + 0.5, q.z / q.w * 0.5 + 0.5]; };
      const lp = toL(P);
      const pos = hand.visible && hand.geometry.attributes.position ? hand.geometry.attributes.position.array : [];
      let best = null;
      for (let i = 0; i < pos.length; i += 3) {
        const h = toL(new THREE.Vector3(pos[i], pos[i + 1], pos[i + 2]));
        const d = Math.hypot(h[0] - lp[0], h[1] - lp[1]);
        if (!best || d < best.d) best = { d, h, v: [pos[i], pos[i + 1], pos[i + 2]] };
      }
      return { hit: hits[0].object.name, P: P.toArray(), light: lp, nearestHand: best };
    },
    setLightFov: (v) => { lightCam.fov = v; lightCam.updateProjectionMatrix(); G.uShadowMatrix.value.multiplyMatrices(lightCam.projectionMatrix, lightCam.matrixWorldInverse); } }, renderer, info: () => renderer.info };
}
