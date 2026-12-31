// INTRO1 진입점 — createIntro(canvas, timeline, {width, height}) → { renderFrame(n), stateAt(n), exportGLB(), audit() }.
// renderFrame(n) 은 n(과 timeline·해상도)만으로 결정되는 순수 함수다: 실시간 시계·Math.random 없음, 이전 프레임 상태 없음
// (잔상도 n-3·n-6 을 다시 그려 만든다).
import * as THREE from 'three';
import { evalTrack, handheld, flickerGain } from './timeline.js';
import { makeGlobals, makeMaterial, linear, GLSL_MELT } from './materials.js';
import { lofiAt } from './lofi.js';
import { buildRoom, COL, PHONE_REFLECT } from './room.js';
import { buildArrival, counterState, gridPlacement, spriteMatrix, MOOG_SPRITE, CAPFLOOR, COUNTER, GLIM_SPRITE, glimTexture, glimRect, TICKETS, ticketScale } from './arrival.js';
import { buildHeldBag, bagMeltAt } from './bag_held.js';
import { buildHand, blendPose, meltDeformJS, meltMaskJS, dripAnchorPos } from './hand.js';
import { buildTunnel, tunnelFlowPos, cardPose } from './tunnel.js';
import { solveHand, handVisible, pinchOffset, restOffset, candyList } from './actors.js';
import { placeCamera } from './rig.js';
import { resolveTimeline } from './cuts.js';
import { Post } from './post.js';

const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

export function createIntro(canvas, tl0, { width, height, ss = 1.5 }) {
  // INTRO3: cuts[] + cN.* 트랙이 있으면 컷을 이어 붙인 유효 타임라인(scene/cuts.js, schema.md §2.1). 없으면 그대로(스파이크)
  const tl = resolveTimeline(tl0);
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
  // INTRO3A: 도착 장면 자산(창구·버섯 갓·무그 스프라이트, 기본 숨김) + 손에 쥔 봉지(구김 메시, 손 로컬 정점 — 매 프레임 손 행렬 H)
  objs.push(...buildArrival(G, seed));
  // INTRO3D: C6 카드 통로(뷰 공간 카드 56장, 기본 숨김 — tunnel.cards 트랙이 켬)
  const tunnelCards = buildTunnel(G, seed);
  objs.push(...tunnelCards);
  {
    const hb = buildHeldBag(seed), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(hb.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(hb.col, 3));
    g.setAttribute('aBagUV', new THREE.Float32BufferAttribute(hb.uv, 2));   // 녹아내림 결합(C5)용 봉지 매개변수
    // 정점색 비례 자체 발광 0.3: 손 밑 그늘에 매달려도 분홍·시안이 제 색으로 읽히게(콘티 §3 C5 '봉지 색 유지' — 상수 발광은 회보라로 떴다)
    const m = new THREE.Mesh(g, makeMaterial(G, { side: THREE.DoubleSide, emisVert: 0.3, bagMelt: true }));   // INTRO3D: bagMelt = 점액 결합(C5)
    m.name = 'bag_held'; m.userData = { id: 'bag_held', foldable: false };
    m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false;
    objs.push(m);
  }
  const byId = {};
  for (const o of objs) { scene.add(o); byId[o.userData.id] = o; }
  // INTRO3C: 바닥 위 얇은 층(카펫 4 mm · 웅덩이 · 번호표)은 원근↔직교 보간 투영 구간(C7 1196–1216)에서 바닥과 깊이 경합(r1 1199·1210–1212 카펫 사라짐)
  // → 깊이 오프셋으로 층 순서 고정(바닥 < 카펫 < 웅덩이·번호표). 형상·색 불변
  for (const [id, k] of [['carpet', 2], ['puddle', 4], ...Array.from({ length: 8 }, (_, i) => ['ticket_' + i, 6])]) {
    const o = byId[id];
    if (o) { o.material.polygonOffset = true; o.material.polygonOffsetFactor = -k; o.material.polygonOffsetUnits = -4 * k; }
  }

  // 손 메시(손마다 하나, 매 프레임 속성 교체). R = 오른손(녹는 손), L = 왼손(받치는 손, 녹지 않음 — uMelt 무시)
  const handMeshes = {};
  for (const hd of tl.hands) {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), makeMaterial(G, { color: 0xffffff, isHand: true, side: THREE.DoubleSide }));
    m.frustumCulled = false;
    m.name = hd.id === 'R' ? 'hand' : 'hand_' + hd.id;
    m.userData.hd = hd;
    scene.add(m);
    handMeshes[hd.id] = m;
  }
  const hand = handMeshes.R;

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

  // INTRO3C: 가구 슬라이드 [id, 방향(−1 왼쪽), 이동량 m] — 책상 쪽은 왼쪽, 침대 쪽은 오른쪽. 가까운(큰) 물체일수록 더 멀리(패럴랙스)
  const SLIDE = [
    ...['desk', 'chair', 'ramen', 'receipts', 'envelopes', 'photo_frame', 'phone', 'phone_screen', 'phone_reflect', 'bag', 'candy_pick', 'candy_b', 'candy_c'].map((id) => [id, -1, 3.2]),
    ['bed', 1, 3.3], ['laundry', 1, 3.2], ['clock', 1, 2.4],
  ];
  const glimTex = glimTexture();
  let glimState = null;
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
  // INTRO3A 자산 상태 트랙: 없으면 기본값(schema.md §4.7) — 컷 담당이 트랙을 넣기 전에도 렌더가 그대로
  const A = (name, f, d) => (tl.tracks[name] ? evalTrack(tl.tracks[name], f) : d);
  const fps = tl.meta.fps;

  // ---- 손 상태(순수, actors.js) ----
  // 집기 정렬: align 구간에서는 attach 프레임의 지문 중점이 캔디 정지 위치와 정확히 겹치도록 손목 목표를 평행이동(IK 가 팔을 다시 푼다)
  // INTRO3A: 캔디 여러 알(tl.candies[], 없으면 tl.candy 한 알) — 알마다 attachFrame 정렬 오프셋, align 구간이 겹치지 않아야 한다
  const candies = candyList(tl);
  const alignDeltas = candies.map((c) => pinchOffset(tl, byId[c.id].userData.rest, c.attachFrame));
  const restDelta = Object.fromEntries(tl.hands.map((hd) => [hd.id, restOffset(tl, hd)]));
  function offsetFor(hd, f) {
    if (hd.id === 'R') { const i = candies.findIndex((c) => f >= c.align.range[0] && f <= c.align.range[1]); return i >= 0 ? alignDeltas[i] : null; }
    return restDelta[hd.id];
  }
  const handCache = new Map();   // 같은 프레임 안 재사용(순수 함수라 결과 동일)
  function handAt(f, id = 'R') {
    const key = id + ':' + f;
    if (!handCache.has(key)) {
      if (handCache.size > 64) handCache.clear();
      const hd = tl.hands.find((h) => h.id === id);
      const s = solveHand(tl, hd, f, offsetFor(hd, f));
      handCache.set(key, { st: { H: s.fr.H }, data: s.data, solve: s });
    }
    return handCache.get(key);
  }

  function setHandGeometry(data, hand) {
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
    const D = Math.PI / 180;
    placeCamera(camera, P, handheld(tl.handheld, f, fps), f, width, height);
    // 조명·안개·셰이딩
    const gain = ghost ? 1 : flickerGain(tl, f);
    const li = P('light.intensity', f) * gain;
    G.uLightColor.value.copy(lightBase).multiplyScalar(li);
    G.uFrame.value = f;
    G.uFogDensity.value = P('fog.density', f);
    G.uShadeSteps.value = P('shade.steps', f);
    G.uWarp.value.set(P('room.stretchZ', f), P('room.stretchY', f), P('room.twist', f), P('room.wobble', f));
    G.uMelt.value = P('hand.melt', f);
    G.uArmMelt.value = A('hand.armMelt', f, 0);   // INTRO3D 팔 구간 녹음(C5 2단) — 트랙 없으면 0
    G.uTunnel.value = A('tunnel.flow', f, 0);     // INTRO3D C6 접힌 물체 흐름
    G.uDripLen.value = P('hand.dripLen', f);
    G.uNeon.value = P('hand.neon', f);
    G.uFlatLight.value = P('light.flat', f);
    G.uShadowK.value = P('light.shadowK', f);
    G.uFlatGain.value = P('light.flatGain', f);
    // INTRO2 lofi(정점 스냅·안개·거친 텍스처) — 잔상 렌더(반해상도 RT)에선 스냅 끔
    const lf = lofiAt(tl, f, width, height);
    if (lf.snap && !ghost) G.uSnap.value.set(lf.snap[0], lf.snap[1]); else G.uSnap.value.set(0, 0);
    G.uLofiFog.value.set(tl.lofi.fog.near, tl.lofi.fog.far, lf.fogK, 0);
    G.uLofiFogColor.value.copy(linear(tl.lofi.fog.color));
    G.uLofiTex.value.set(tl.lofi.tex.cell, lf.texK);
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
    tl.fold.forEach((fo, i) => {
      const k = smooth(0, 1, (fa - fo.delay) / fo.span);
      foldOf[fo.id] = { k, angle: fo.angle * D, center: fo.center || byId[fo.id].userData.center, ph: (i * 0.618) % 1 };   // ph: INTRO3D 통로 흐름 물체별 세기
    });
    for (const o of objs) {
      const id = o.userData.foldWith || o.userData.id;
      const fd = foldOf[id];
      const u = o.material.userData.local;
      if (fd) { u.uFold.value = fd.k; u.uFoldAngle.value = fd.angle; u.uFoldCenter.value.set(...fd.center); u.uTunnelPh.value = fd.ph; }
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
    const pfm = A('portal.fogMul', f, 1);   // INTRO3D C6: 벽·바닥·천장이 안개로 꺼지는 동안 마키만 남김
    neon.uFogMul.value = pfm; pg.uFogMul.value = pfm;
    const ce = P('carpet.extend', f);
    byId.carpet.visible = ce > 0.0005;
    byId.carpet.scale.set(1, 1, Math.max(ce, 1e-4));
    const form = P('marker.form', f);
    const mk = byId.glim_marker;
    // INTRO3C: 컷 타임라인이면 마커·웅덩이 자리 = 글림 도착 자리(GLIM_SPRITE.anchor). 스파이크 재현(컷 없음)은 room.js 원래 자리
    if (tl.cutTable) { mk.position.set(GLIM_SPRITE.anchor[0], 0.006, GLIM_SPRITE.anchor[2]); byId.puddle.position.set(GLIM_SPRITE.anchor[0], 0.005, GLIM_SPRITE.anchor[2]); }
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
    byId.phone_reflect.material.userData.local.uColor.value.copy(linear(PHONE_REFLECT.color)).lerp(linear(0x9cc2e6).multiplyScalar(1.3), pgw);   // 알림 빛이 켜지면 반사 띠가 화면에 묻힘
    // INTRO3A 창구 변형: 마키가 내려오고(창 유리 빛은 꺼짐) 창구 몸체가 바닥에서 솟는다
    const cst = counterState(A('counter.lower', f, 0));
    byId.portal_neon.position.y = cst.marqueeDy;
    pg.uAlpha.value *= cst.glassK;
    byId.portal_glass.visible = byId.portal_glass.visible && cst.glassK > 0.0005;
    byId.counter.visible = cst.visible;
    byId.counter.scale.set(1, Math.max(cst.bodyScaleY, 1e-4), 1);
    byId.window_frame.position.y = cst.marqueeDy;   // 창틀이 창구의 흰 테가 됨
    byId.blinds.scale.set(1, Math.max(cst.blindsScaleY, 1e-4), 1);   // 블라인드는 맨 위 날개를 축으로 말려 올라감
    byId.blinds.position.y = COUNTER.blindsTop * (1 - cst.blindsScaleY);
    byId.blinds.visible = cst.blindsScaleY > 0.001;
    const plug = byId.counter_plug, pu = plug.material.userData.local;
    pu.uAlpha.value = cst.plugAlpha; plug.visible = cst.plugAlpha > 0.0005;
    pu.uColor.value.copy(byId.room_shell.material.userData.local.uColor.value);   // 벽 틴트(C7–C8 중성화 등)를 그대로 따름 — 패치가 벽과 다른 색으로 뜨지 않게
    plug.material.transparent = cst.plugAlpha < 0.999; plug.material.depthWrite = cst.plugAlpha >= 0.999;
    // 버섯 갓 바닥 + 무그 스프라이트: 직교 카메라에서 활성 격자(post.grid·lofi 내부 해상도 중 거친 쪽)에 정렬
    const cam = { pos: P('cam.pos', f), target: P('cam.target', f), fov: P('cam.fov', f), roll: P('cam.roll', f) };
    const lfA = lofiAt(tl, f, width, height), gw0 = P('post.grid', f), gw = gw0 >= 1920 ? width : gw0;
    const snapH = lfA.iw < gw ? lfA.ih : Math.round(gw * height / width);
    const cf = A('capfloor.fill', f, 0);
    byId.capfloor.visible = cf > 0.0005;
    if (byId.capfloor.visible) {
      const s = smooth(0, 1, cf);
      const pc = gridPlacement(cam, CAPFLOOR.c, { texels: 0, footRow: -1, snapH, texelH: tl.meta.logicalGrid[1] });
      byId.capfloor.position.copy(pc.corner);
      byId.capfloor.scale.set(Math.max(s, 1e-4), Math.max(s, 1e-4), Math.max(s, 1e-4));
    }
    const sp = byId.moog_sprite;
    sp.visible = A('moog.sprite', f, 0) > 0.5;
    if (sp.visible) {
      const pl = gridPlacement(cam, MOOG_SPRITE.anchor, { texels: MOOG_SPRITE.texels, footRow: MOOG_SPRITE.footRow, snapH, texelH: tl.meta.logicalGrid[1] });
      sp.matrix.copy(spriteMatrix(pl)); sp.matrixWorldNeedsUpdate = true;
      sp.material.userData.local.uFill.value = A('moog.fill', f, 1);
    }

    // ---- INTRO3C C7–C8(트랙이 없으면 전부 기본값 — 앞 컷·스파이크 렌더 불변) ----
    // 벽 틴트(room_shell·wall_back·벽 패치 재질 배율, 선형) — C7 중성화(보라 가드)
    const wt = A('wall.tint', f, null);
    for (const id of ['room_shell', 'wall_back']) byId[id].material.userData.local.uColor.value.set(...(wt ? wt.map((x) => x) : [1, 1, 1]));
    pu.uColor.value.copy(byId.room_shell.material.userData.local.uColor.value);
    // 바닥 B: 웅덩이 자리가 카펫으로 채워지고(웅덩이 페이드) 번호표가 창구 쪽부터 놓인다
    const ff = A('floor.fill', f, 0);
    pd.material.userData.local.uAlpha.value *= 1 - smooth(0, 0.6, ff);
    pd.visible = pd.visible && ff < 0.6;
    TICKETS.list.forEach((t, i) => {
      const m = byId['ticket_' + i], k = ticketScale(ff, i);
      m.visible = k > 0.0005;
      const c = m.userData.center;
      m.scale.setScalar(Math.max(k, 1e-4)); m.position.set(c[0] * (1 - k), c[1] * (1 - k), c[2] * (1 - k));
    });
    // 가구 슬라이드(C8): 직교 화면에서 물체별로 화면 밖으로 밀림(2D 패럴랙스 — 물체마다 거리 배율, 이동량은 게임 격자 칸 정수배)
    const fs = A('furniture.slide', f, 0);
    {
      const dist = Math.hypot(cam.pos[0] - cam.target[0], cam.pos[1] - cam.target[1], cam.pos[2] - cam.target[2]);
      const cell = 2 * dist * Math.tan(cam.fov * Math.PI / 360) / tl.meta.logicalGrid[1];
      for (const [id, dir, k] of SLIDE) {
        const o = byId[id];
        if (!o) continue;
        const dx = Math.round(dir * k * smooth(0, 1, fs) / cell) * cell;
        if (o.userData.slideBase === undefined) o.userData.slideBase = o.position.x;
        if (!o.matrixAutoUpdate) continue;   // 손에 붙은 물체(행렬 직접)는 건드리지 않음
        o.position.x = o.userData.slideBase + dx;
        const u = o.material.userData.local;
        if (u.uFold.value > 0 && dx) u.uFoldCenter.value.x += dx;
      }
    }
    // 바탕(장면 밖) 색 scene.bg = 선형 RGB(C8: 검정 → 그레이딩 뒤 trip32 PAL[1] #120a2a 로 떨어지게 역산한 값, intro3c_build.mjs)
    scene.background.setRGB(...A('scene.bg', f, [0, 0, 0]));
    // 글림 스프라이트(마지막 픽셀 패스에서 덮음 — post.js). 켜지면 3D 실루엣 마커는 숨김
    glimState = null;
    if (A('glim.sprite', f, 0) > 0.5) {
      mk.visible = false;
      const v = new THREE.Vector3(...GLIM_SPRITE.anchor);
      camera.updateMatrixWorld();
      v.project(camera);
      const view = Math.round(A('glim.view', f, 0));
      glimState = { tex: glimTex, rect: glimRect(v.x, v.y, tl.meta.logicalGrid), view: view >= 1 ? 1 : 0, fill: view === 1 ? -1 : view >= 2 ? 6 : A('glim.fillStage', f, 6),
        sil: [5 / 255, 3 / 255, 15 / 255], log: tl.meta.logicalGrid };
    }

    // 손
    let hd = null;
    for (const h of tl.hands) {
      const vis = handVisible(tl, h, f);
      handMeshes[h.id].visible = vis;
      if (vis) { const d = handAt(f, h.id).data; setHandGeometry(d, handMeshes[h.id]); if (h.id === 'R') hd = d; }
    }
    const hv = hand.visible;
    // 캔디(알마다: attachFrame 부터 손에 붙고 hideFrame 부터 숨김)
    for (const c of candies) {
      const cp = byId[c.id];
      const attach = f >= c.attachFrame;
      cp.visible = f < c.hideFrame;
      if (attach && hv && cp.visible) {
        const ha = handAt(c.attachFrame).st.H.clone();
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
    }
    // INTRO3A 손에 쥔 봉지(bag.held step): 오른손 행렬에 붙이고 책상 위 봉지는 숨긴다
    const held = A('bag.held', f, 0) > 0.5 && hv;
    byId.bag_held.visible = held;
    byId.bag.visible = !held && A('bag.desk', f, 1) > 0.5;   // INTRO3D bag.desk: 손이 화면을 떠난 뒤(C6–) 책상 봉지가 다시 나타나지 않게
    // INTRO3B 책상 봉지 집기(bag.grab step = 붙는 프레임, 0 = 없음): 그 프레임부터 오른손 행렬의 상대 변환을 따라 강체로 들림(캔디와 같은 식).
    // 쥔 구김 봉지(bag.held)로의 교체는 봉지가 화면 밖에 있을 때(C4 f600) — 형상이 달라 화면 안 교체는 튄다
    const gf = A('bag.grab', f, 0);
    if (gf > 0 && f >= gf && hv && !held) {
      byId.bag.matrixAutoUpdate = false;
      byId.bag.matrix.copy(handAt(f).st.H.clone().multiply(handAt(gf).st.H.clone().invert()));
      byId.bag.matrixWorldNeedsUpdate = true;
    } else if (!byId.bag.matrixAutoUpdate) {
      byId.bag.matrix.identity(); byId.bag.matrixAutoUpdate = true; byId.bag.matrixWorldNeedsUpdate = true;
    }
    if (held) { byId.bag_held.matrix.copy(handAt(f).st.H); byId.bag_held.matrixWorldNeedsUpdate = true; }
    // INTRO3D 봉지–점액 결합(C5): 쥔 자리(판 중심)를 손바닥 정점처럼 녹여 그 변위만큼 봉지 전체가 따라 처지고, 아랫변은 더 늘어짐.
    // 손바닥 속성(축 = 판 중심 높이의 손바닥 축, aTip ≈ −0.2, 아래 정도 0.5)으로 같은 식(meltDeformJS) — 메시 수준 변형, 관절·포즈와 무관
    {
      const bu = byId.bag_held.material.userData.local;
      bu.uBagSag.value.set(0, 0, 0); bu.uBagDroop.value = 0; bu.uBagNeon.value = 0;
      if (held && P('hand.melt', f) > 0.001) {
        const bm = bagMeltAt(handAt(f).st.H, P('hand.melt', f), P('hand.dripLen', f), A('hand.armMelt', f, 0), tl.melt.delays.palm);
        bu.uBagSag.value.set(...bm.sag); bu.uBagDroop.value = bm.droop; bu.uBagNeon.value = bm.neon * P('hand.neon', f);
      }
    }
    // 물방울
    const g = 9.81, dt = 1 / fps;
    tl.drips.forEach((dp, i) => {
      const m = drops[i];
      const grow = dp.grow;
      // INTRO3D: 떨어진 뒤(f ≥ frame)에는 손이 화면을 떠나도(C5 끝 손이 아래로 빠짐) 낙하를 이어 그린다 — 맺히는 동안만 손이 보여야 함
      if (f < dp.frame - grow || (f < dp.frame && !hv)) { m.visible = false; return; }
      const tf = Math.min(f, dp.frame);
      const hs = handAt(tf).data.tipInfos[dp.finger];
      const melt = P('hand.melt', tf), dl = P('hand.dripLen', tf);
      const p = dripAnchorPos(hs, dp.finger, tl.melt.delays, melt, dl, A('hand.armMelt', tf, 0));
      const age = (f - dp.frame) * dt;
      const s = f < dp.frame ? smooth(0, 1, (f - (dp.frame - grow)) / grow) : 1;
      const vy = age > 0 ? g * age : 0;
      const y = p[1] - 0.008 * s - (age > 0 ? 0.5 * g * age * age : 0);
      m.visible = y > 0.0062;   // 바닥에 닿으면 숨김(INTRO2: 바닥 관통 방지 — collision_check ⑤ 와 같은 식)
      m.position.set(p[0], y, p[2]);
      m.scale.set(s * 0.9, s * (1.0 + Math.min(vy * 0.35, 0.8)), s * 0.9);
      const u = m.material.userData.local;
      u.uColor.value.copy(linear(dp.color)).multiplyScalar(0.9);
      u.uEmissive.value.copy(linear(dp.color)).multiplyScalar(0.3 * P('hand.neon', tf));
    });
    // INTRO3D 카드 통로(C6): 카메라 행렬 × 뷰 공간 자리. tunnel.cards 0 이면 전부 숨김
    {
      const cv = A('tunnel.cards', f, 0);
      camera.updateMatrixWorld();
      const Pf = cv > 0 ? tunnelFlowPos((k) => A('tunnel.cards', k, 0), f) : 0;
      for (const c of tunnelCards) {
        if (cv <= 0) { c.visible = false; continue; }
        const st = cardPose(c.userData.tunnel, Pf);
        const a = st.alpha * cv;
        c.visible = a > 0.004;
        if (!c.visible) continue;
        c.matrix.copy(camera.matrixWorld).multiply(st.m); c.matrixWorldNeedsUpdate = true;
        c.material.userData.local.uAlpha.value = a;
        c.material.depthWrite = a > 0.98;
      }
    }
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
    if (debugShadowHidden.has('hand')) for (const h of Object.values(handMeshes)) { tr.push([h, h.visible]); h.visible = false; }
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
      lofi: lofiAt(tl, f, width, height), frame: f,
      blink: A('post.blink', f, 0),   // INTRO3B 깜빡임(C4) — 트랙 없으면 0
    };
  }

  // INTRO2 실루엣 테스트용: 손(손목 앞, 팔·소매 제외)만 흰색, 나머지 검정 — 녹아내림 변형은 같은 식. 포스트 없음.
  const silMat = new THREE.ShaderMaterial({
    uniforms: { uMelt: G.uMelt, uDripLen: G.uDripLen, uArmMelt: G.uArmMelt },
    vertexShader: `${GLSL_MELT}
attribute float aTip; attribute vec3 aAxis; attribute float aStrand; attribute float aLow; attribute float aDelay;
varying float vTip;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); w.xyz = meltDeform(w.xyz, aAxis, aTip, aStrand, aLow, aDelay); vTip = aTip; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying float vTip; void main() { if (vTip < -1.5) discard; gl_FragColor = vec4(1.0); }`,
    side: THREE.DoubleSide,
  });
  function renderSilhouette(n, id = 'R') {
    apply(n);
    const saved = [];
    scene.traverse((o) => { if (o.isMesh) saved.push([o, o.visible, o.material]); });
    for (const [o] of saved) o.visible = false;
    const hm = handMeshes[id];
    hm.visible = handVisible(tl, tl.hands.find((h) => h.id === id), n);
    hm.material = silMat;
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(scene, camera);
    for (const [o, v, m] of saved) { o.visible = v; o.material = m; }
    return { frame: n, visible: hm.visible };
  }

  // INTRO2 모델 실루엣(정준 시점): 기본 포즈 손을 손등/손바닥 정면에서 — 컷과 무관한 '손 모양' 자체의 실루엣 테스트
  // INTRO3A: withBag = 손에 쥔 봉지(hold_bag 판 정의, 손 로컬)를 같은 흰색으로 함께 — '봉지 포함 실루엣' 대조군
  function renderCanonical(handedness = 'right', view = 'dorsal', poseName = 'present', withBag = false) {
    const s = handedness === 'left' ? -1 : 1;
    const I = new THREE.Matrix4();
    const pose = tl.handPoses.find((p) => p.name === poseName).fingers;
    const d = buildHand({ H: I, A: I, pose, delays: tl.melt.delays, s }, seed);
    const m = new THREE.Mesh(new THREE.BufferGeometry(), silMat);
    setHandGeometry(d, m);
    m.frustumCulled = false;
    const sc = new THREE.Scene(); sc.add(m);
    if (withBag) { const bm = new THREE.Mesh(byId.bag_held.geometry, silMat); bm.frustumCulled = false; sc.add(bm); }
    const cam = new THREE.PerspectiveCamera(30, width / height, 0.01, 5);
    cam.position.set(0, 0.07, view === 'dorsal' ? 0.55 : -0.55); cam.up.set(0, 1, 0); cam.lookAt(0, 0.07, 0);
    G.uMelt.value = 0;
    renderer.setRenderTarget(null); renderer.setClearColor(0x000000, 1); renderer.clear();
    renderer.render(sc, cam);
    m.geometry.dispose();
    return { handedness, view, withBag };
  }

  function renderFrame(n) {
    const pp = postParams(n);
    const set = post.setFor(pp.lofi);
    const useGhost = pp.ghost > 0.001;
    if (useGhost) {
      const [o1, o2] = tl.post.ghostOffsets;
      apply(Math.max(n - o1, 0), true); renderScene(set.g1 || post.g1);
      apply(Math.max(n - o2, 0), true); renderScene(set.g2 || post.g2);
    }
    apply(n);
    // 디버그 숨김(probe_culprit 전용) — 렌더 뒤 원래 가시성으로 복원
    const dbgSaved = [];
    for (const id of debugHidden) {
      const list = byId[id] ? [byId[id]] : id === 'hand' ? [hand] : id === 'drops' ? drops : [];
      for (const o of list) { dbgSaved.push([o, o.visible]); o.visible = false; }
    }
    renderScene(set.main);
    for (const [o, v] of dbgSaved) o.visible = v;
    pp.sprite = glimState;
    post.run(pp, useGhost);
    return { frame: n };
  }

  // ⑥ 변형 감사: 손 삼각형의 변 길이 늘어남(녹기 전 대비)·NaN·가는 조각을 JS 미러 식(meltDeformJS)으로 계산
  function auditData(data, melt, dl, am = 0) {
    const n = data.pos.length / 3;
    let maxRatio = 1, maxEdge = 0, nan = 0, maxMask = 0, slivers = 0, maxAxisDist = 0;
    const def = [];
    for (let i = 0; i < n; i++) {
      const p = [data.pos[3 * i], data.pos[3 * i + 1], data.pos[3 * i + 2]];
      const ax = [data.axis[3 * i], data.axis[3 * i + 1], data.axis[3 * i + 2]];
      const q = meltDeformJS(p, ax, data.tip[i], data.strand[i], data.low[i], data.delay[i], melt, dl, am);
      if (!q.every(Number.isFinite)) nan++;
      if (data.tip[i] > -1.5) maxAxisDist = Math.max(maxAxisDist, Math.hypot(p[0] - ax[0], p[1] - ax[1], p[2] - ax[2]));  // 떠 있는 조각 검출(팔·소매 제외)
      maxMask = Math.max(maxMask, meltMaskJS(data.tip[i], data.delay[i], melt, am));
      def.push(q);
    }
    const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    for (let t = 0; t < n; t += 3) {
      const P0 = [0, 1, 2].map((k) => [data.pos[3 * (t + k)], data.pos[3 * (t + k) + 1], data.pos[3 * (t + k) + 2]]);
      const Q = [def[t], def[t + 1], def[t + 2]];
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
        const l0 = len(P0[a], P0[b]), l1 = len(Q[a], Q[b]);
        if (l0 > 0.002) maxRatio = Math.max(maxRatio, l1 / l0);   // INTRO2: 2 mm 미만 변(손끝 부채꼴·마디 주름)은 비율이 의미 없이 폭주 — 절대 길이는 maxEdge 로 본다
        maxEdge = Math.max(maxEdge, l1);
      }
      // 가는 조각(넓이/둘레² < 0.004, 정삼각형은 0.048) — 플랫 셰이딩 반짝임 위험 지표
      const e1 = [Q[1][0] - Q[0][0], Q[1][1] - Q[0][1], Q[1][2] - Q[0][2]], e2 = [Q[2][0] - Q[0][0], Q[2][1] - Q[0][1], Q[2][2] - Q[0][2]];
      const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const area = 0.5 * Math.hypot(...cr);
      const per = len(Q[0], Q[1]) + len(Q[1], Q[2]) + len(Q[2], Q[0]);
      if (per > 0.01 && area / (per * per) < 0.004) slivers++;
    }
    return { melt, dripLen: dl, armMelt: am, maxMask, maxRatio: +maxRatio.toFixed(3), maxEdge: +maxEdge.toFixed(4), maxAxisDist: +maxAxisDist.toFixed(4), nan, slivers, tris: n / 3 };
  }
  function audit(frames) {
    return frames.map((f) => {
      if (P('hand.visible', f) <= 0.5) return { frame: f, hand: false };
      return { frame: f, hand: true, ...auditData(handAt(f).data, P('hand.melt', f), P('hand.dripLen', f), A('hand.armMelt', f, 0)) };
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
      if (o.userData.id === 'glim_marker' || o.userData.id === 'puddle') { const c = toStd(o); c.scale.set(1, 1, 1); roomScene.add(c); continue; }
      if (o.userData.id === 'moog_sprite' || o.userData.tunnel) continue;   // INTRO3D 통로 카드는 뷰 공간 효과(glb 제외)   // INTRO3A: 텍스처 스프라이트는 glb 대신 PNG(out/intro3/assets/moog_back_64.png)·moog_back.js 로
      if (o.userData.id === 'counter' || o.userData.id === 'capfloor') { const c = toStd(o); c.scale.set(1, 1, 1); c.visible = true; roomScene.add(c); continue; }
      roomScene.add(toStd(o));
    }
    const handScene = new THREE.Scene();
    // 기본 포즈 오른손·왼손(손목 곧게, 손 로컬 = 월드, 팔은 전완 피부까지) — 왼손은 handedness 로 생성(미러 변환 없음)
    for (const hdef of tl.hands) {
      const s = hdef.handedness === 'left' ? -1 : 1;
      const I = new THREE.Matrix4();
      const rest = buildHand({ H: I, A: I, pose: blendPose(tl.handPoses.map((p) => p.fingers), tl.handRestPose), delays: tl.melt.delays, s }, seed);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(rest.pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(rest.col, 3));
      g.setAttribute('_tip', new THREE.Float32BufferAttribute(rest.tip, 1));
      g.setAttribute('_strand', new THREE.Float32BufferAttribute(rest.strand, 1));
      g.setAttribute('_delay', new THREE.Float32BufferAttribute(rest.delay, 1));
      const hm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 }));
      hm.name = 'hand_rest_' + hdef.handedness;
      hm.position.x = s * 0.07;
      handScene.add(hm);
    }
    const bin = async (sc) => new Uint8Array(await exp.parseAsync(sc, { binary: true }));
    const b2s = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
    return { room: b2s(await bin(roomScene)), hand: b2s(await bin(handScene)) };
  }

  return { tl, renderFrame, renderSilhouette, renderCanonical, audit, auditRange, cameraAt, exportGLB, debug: { byId, hand, drops, scene, hidden: debugHidden, shadowHidden: debugShadowHidden,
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
