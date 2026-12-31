// INTRO3C 생성기 — 콘티 §3 C7(1110–1289 평면화·픽셀화) · C8(1290–1499 도착·이음) 의 cuts[] 두 줄과 `c7.`·`c8.` 트랙을 timeline.json 에 쓴다.
// 수치 정본은 이 파일(손편집 금지 — 고치고 다시 돌린다). 남의 컷 줄·트랙은 건드리지 않음(쓰기 직전에 다시 읽고 줄 단위 교체, intro3b_build 와 같은 방식).
// 근거: docs/INTRO_STORYBOARD.md §3 C7·C8, docs/CHARACTER_BIBLE.md §2.3–2.5(A안 격자 135→360, 글림 정면·눈부터, 바닥 B), docs/INTRO3D.md §16.
// usage: node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3c_build.mjs [--dry]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveTimeline } from '../../assets/intro3d/scene/cuts.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TL_PATH = path.join(ROOT, 'assets/intro3d/timeline.json');
const MINE = ['c7', 'c8'];

// ---- 조정 노브(회차 기록: out/intro3/c/review_*.md) ----
export const KNOB = {
  // 스파이크 S4(360–449) → C7(1110–1289) 리타임: g(s) = 1110 + 2·(s − 360)
  // 벽 틴트(선형 배율): 스파이크 회벽 #828b95 가 분할 톤·채도·trip32 양자화를 거쳐 라벤더 PAL[30] 로 떨어지던 것을 중성으로
  wallTint: [1.0, 1.0, 1.0],
  splitEnd: 0.0,        // 분할 톤(중간 마젠타) C7 끝 값 — 스파이크 0.4 가 벽을 보라로 밀었다
  satEnd: 1.1,          // 채도 C7 끝(스파이크 1.25)
  exposureHold: 1.15,   // C7 끝 ~ C8 홀드 노출
  exposureEnd: 1.43,    // 이음 램프 끝(콘티 ⑥ +0.3 EV) — 평균 휘도 50 목표로 seam_check 에서 맞춤
  contrastEnd: 1.1,
  bgTarget: '#120a2a',
  carpetEnd: 1.62,      // 카펫 z 배율(1.5 m × k, 벽 −1.98 부터) — 글림 발밑 z +0.30 을 지나 +0.45 까지
  ditherC8: 0.3,
  wallTintC8: [1.0, 1.0, 1.0],  // 장면 밖 바탕 = 게임 바탕 PAL[1]
};

// 실험용 덮어쓰기(정본은 위 값): INTRO3C_KNOB='{"exposureEnd":1.4}'
Object.assign(KNOB, JSON.parse(process.env.INTRO3C_KNOB || '{}'));
const g = (s) => 1110 + 2 * (s - 360);
const k = (f, v, o) => (o ? [f, v, o] : [f, v]);
const T = (interp, keys) => ({ interp, keys });

// 바탕 역산: 출력 sRGB t ← 그레이딩(노출 E·채도 1 근사·분할 0·ACES·대비 C)의 역함수(채널별). 팔레트 양자화가 최근접이라 근사로 충분(seam_check 가 확인)
function srgbToLin(c) { return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
function invAces(y) { const a = 2.51 - 2.43 * y, b = 0.03 - 0.59 * y, c = -0.14 * y; return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a); }
function bgLinear(hex, E, C) {
  return [1, 3, 5].map((i) => +(invAces(srgbToLin(parseInt(hex.slice(i, i + 2), 16) / 255) ** (1 / C)) / E).toFixed(5));
}

// ---- C7 ----
const c7 = {
  id: 'c7', start: 1110, end: 1289, cutIn: false,
  shots: [{ id: 'C7_flatten', start: 1110, end: 1289, cutIn: false, intent: '평면화·픽셀화: 원근 → 직교, 셰이딩·격자 단계 축소, 전역 해상도 135→360(A안), trip32 수렴, 글림 실루엣 마커가 섬', hands: [] }],
  intendedSteps: [
    { name: 'pixel_step_1', frame: 1158, grid: 1600, shadeSteps: 8, globalHeight: 180 },
    { name: 'pixel_step_2', frame: 1182, grid: 1280, shadeSteps: 6, globalHeight: 216 },
    { name: 'pixel_step_3', frame: 1206, grid: 960, shadeSteps: 4, globalHeight: 270 },
    { name: 'pixel_step_4', frame: 1230, grid: 640, shadeSteps: 3, globalHeight: 360, note: '해상도 상승 램프 끝 — 전역 내부 높이 360 = 게임 논리 격자 640×360(콘티 A안 resolution_ramp_up)' },
  ],
  intendedChanges: [
    { name: 'fog_lift', frames: [1110, 1205], maxAbsDL: 2.0, note: 'C6 끝 안개(검정 통로)가 걷히며 평면화되는 방이 드러남 — 평균 휘도 한 방향 상승' },
    { name: 'side_walls_unfold', frames: [g(396), g(412)], note: '직교 수렴으로 옆벽이 모서리로 접히며 바깥 어둠이 양옆에서 드러남(스파이크 396–412 리타임)' },
    { name: 'resolution_ramp_up', frames: [1158, 1230], maxAbsDL: 6, note: '전역 내부 해상도 135→180→216→270→360(콘티 A안). 단계 프레임은 intendedSteps pixel_step_1..4' },
  ],
  audioCues: [
    { name: 'flatten_whoosh', frame: 1110 }, { name: 'pixel_step', frame: 1158 }, { name: 'pixel_step', frame: 1182 },
    { name: 'pixel_step', frame: 1206 }, { name: 'pixel_step', frame: 1230 }, { name: 'roulette_stop', frame: 1230 },
  ],
};
const T7 = {
  'cam.pos': T('qh', [k(1110, [0, 1.9, 1.05]), k(1176, [0, 2.3, 1.36]), k(g(418), [0, 2.565, 1.471])]),
  'cam.target': T('qh', [k(1110, [0, 0.95, -2.0]), k(1176, [0, 0.82, -2.05]), k(g(418), [0, 0.746, -2.089])]),
  'cam.fov': T('qh', [k(1110, 62), k(g(393), 52), k(g(418), 50.9)]),
  'cam.ortho': T('qh', [k(1110, 0), k(g(366), 0), k(g(416), 1)]),
  'cam.roll': T('qh', [k(1110, 0)]),
  'cam.shake': T('qh', [k(1110, 0.3), k(1150, 0)]),
  'chair.visible': T('step', [k(1110, 0)]),
  'hand.visible': T('step', [k(1110, 0)]),
  'handL.visible': T('step', [k(1110, 0)]),
  'lofi.env': T('qh', [k(1110, 0)]),
  'lofi.globalHeight': T('step', [k(1110, 135), k(1158, 180), k(1182, 216), k(1206, 270), k(1230, 360)]),
  'fog.density': T('qh', [k(1110, 0.6), k(1145, 0.3), k(1205, 0.0)]),   // r2: 60 f 램프는 가운데 ΔL 2.5/프레임(①) → 95 f 로 늘림
  'ceiling.alpha': T('qh', [k(1110, 1), k(g(370), 1), k(g(400), 0)]),
  'carpet.extend': T('qh', [k(1110, 0), k(g(372), 0), k(g(416), 1)]),
  'fold.amount': T('qh', [k(1110, 1.2)]),
  'portal.glow': T('qh', [k(1110, 1.0)]),
  'marker.form': T('qh', [k(1110, 0), k(1236, 0), k(1284, 1)]),
  'light.flat': T('qh', [k(1110, 0.4), k(g(414), 1)]),
  'light.flatGain': T('qh', [k(1110, 0.42)]),
  'light.shadowK': T('qh', [k(1110, 0.75), k(g(366), 0.75), k(g(410), 0)]),
  'light.intensity': T('qh', [k(1110, 1.5), k(g(420), 1.3)]),
  'shade.steps': T('step', [k(1110, 32), k(1158, 8), k(1182, 6), k(1206, 4), k(1230, 3)]),
  'post.grid': T('step', [k(1110, 1920), k(1158, 1600), k(1182, 1280), k(1206, 960), k(1230, 640)]),
  'post.palMix': T('qh', [k(1110, 0), k(g(396), 0), k(g(432), 1)]),
  'post.dither': T('qh', [k(1110, 0), k(1238, 0), k(1262, 0.3)]),
  'post.bloom': T('qh', [k(1110, 0.6), k(1230, 0.4)]),
  'post.ca': T('qh', [k(1110, 4), k(1230, 0)]),
  'post.lens': T('qh', [k(1110, 0.05), k(1150, 0)]),
  'post.ghost': T('qh', [k(1110, 0.3), k(g(410), 0)]),
  'post.hue': T('qh', [k(1110, 0)]),
  'post.sat': T('qh', [k(1110, 1.3), k(1230, KNOB.satEnd)]),
  'post.split': T('qh', [k(1110, 0.5), k(1230, KNOB.splitEnd)]),
  'post.exposure': T('qh', [k(1110, 1.1), k(1230, KNOB.exposureHold)]),
  'post.contrast': T('qh', [k(1110, 1.0), k(1230, KNOB.contrastEnd)]),
  'post.vignette': T('qh', [k(1110, 0.7), k(1230, 0.25)]),
  'post.tint': T('qh', [k(1110, [1, 1, 1])]),
  'room.stretchZ': T('qh', [k(1110, 0.5), k(g(420), 0)]),
  'room.stretchY': T('qh', [k(1110, 0.2), k(g(404), 0)]),
  'room.twist': T('qh', [k(1110, 0)]),
  'room.wobble': T('qh', [k(1110, 0.02), k(g(410), 0)]),
  'wall.tint': T('qh', [k(1110, [1, 1, 1]), k(1230, KNOB.wallTint)]),
};

// ---- C8 ----
// 글림 채움(CHAR1 §2.4 표): fillStage = 단계 수(정면 텍셀 순서 GLIM_ORDER 와 비교). 별눈 왼 1380·오른 1383 → 깜빡임 1386–1387 → 안테나 별 →
// 머리(방사) → 옷깃 → 펜던트 단독 1412 → 재킷·다리 → 금화 1425–1428. 돌아서기 1446–1452: 1449 실루엣 1프레임(의도 단계) → 1450 뒷모습
const FILL = [[1379, 0], [1380, 0.33], [1383, 0.78], [1385, 1.0], [1386, 0], [1387, 0], [1388, 1.0], [1394, 2.0], [1408, 3.0], [1412, 3.5], [1415, 3.9], [1416, 4.0], [1425, 5.0], [1428, 6.0]];
const c8 = {
  id: 'c8', start: 1290, end: 1499, cutIn: false,
  shots: [{ id: 'C8_arrive', start: 1290, end: 1499, cutIn: false, intent: '도착: 가구가 밀려나고 창구·붉은 카펫·번호표 줄, 글림이 정면으로 서서 별눈부터 채워진 뒤 돌아서 뒷모습. 마지막 0.5 s 이음', hands: [] }],
  holdFrames: [1498, 1499],
  intendedSteps: [
    { name: 'glim_sprite_on', frame: 1380, note: '3D 실루엣 마커 → 2D 글림 실루엣(게임 격자 스프라이트)로 교체 + 왼쪽 별눈 점등' },
    { name: 'glim_eye_r', frame: 1383, note: '오른쪽 별눈 점등' },
    { name: 'glim_blink', frame: 1386, frames: [1386, 1387, 1388], note: '별눈 깜빡임 1회(실루엣 2프레임) — 1388 다시 뜸' },
    { name: 'glim_fill', frame: 1389, frames: [1389, 1390, 1391, 1392, 1393, 1394, 1395, 1396, 1397, 1398, 1399, 1400, 1401, 1402, 1403, 1404, 1405, 1406, 1407, 1408, 1409, 1410, 1411, 1412, 1413, 1414, 1415, 1416, 1417, 1418, 1419, 1420, 1421, 1422, 1423, 1424, 1425, 1426, 1427, 1428], note: '안테나 별 → 머리(방사) → 옷깃 → 펜던트 단독(1412) → 재킷·다리 → 금화(1425–1428) 텍셀 단위 채움' },
    { name: 'glim_turn', frame: 1449, frames: [1449, 1450], note: '돌아서기: 1449 실루엣 1프레임 → 1450 뒷모습(측면 자산 없음, CHAR1 §2.4)' },
  ],
  intendedChanges: [
    { name: 'furniture_slide', frames: [1290, 1350], maxAbsDL: 4, note: '가구가 양옆으로 밀려 나감(칸 정수배 이동), 양옆 바탕이 인디고로' },
    { name: 'counter_lower', frames: [1320, 1400], maxAbsDL: 4, note: '마키 하강 → 접수 창구' },
    { name: 'floor_fill', frames: [1340, 1420], maxAbsDL: 3, note: '웅덩이 자리 카펫으로, 번호표가 창구 쪽부터 놓임' },
    { name: 'seam_exposure_ramp', frames: [1485, 1497], note: '이음 노출 램프 +0.3 EV·비네트 0 — 평균 휘도 한 방향 상승(콘티 ⑥)' },
  ],
  audioCues: [
    { name: 'slide_furniture', frame: 1290 }, { name: 'lobby_sting', frame: 1300 }, { name: 'marquee_lower', frame: 1320 },
    { name: 'form_fill', frame: 1380 }, { name: 'eye_blink', frame: 1380 }, { name: 'eye_blink', frame: 1383 }, { name: 'glim_turn', frame: 1449 }, { name: 'hold', frame: 1485 },
  ],
  // T3 슬롯(콘티 §3 자막 훅 요약: 640–760, C5 구간)은 C5 담당 컷이 아직 없어 여기서 함께 기록 — c5.textHooks 에 T3 가 생기면 이 줄을 지운다(INTRO3E 병합 때 id 중복 검사)
  textHooks: [{ id: 'T3', from: 640, to: 760, key: 'intro.scenes[1].lines[0]', slot: '하단 1/3(논리 y 300–340, 21:9 안전 안) — 영상 위 오버레이, 글자는 게임이 얹음', owner: 'c5' }, { id: 'T4', from: 1500, to: null, key: 'intro.scenes[1].lines[1]', slot: '영상 뒤 2D 카드(cutscene 2장면) — 영상 위 글자 0, 0프레임 컷' }],
};
const bg = bgLinear(KNOB.bgTarget, KNOB.exposureHold, KNOB.contrastEnd);
const T8 = {
  'furniture.slide': T('qh', [k(1290, 0), k(1350, 1)]),
  'scene.bg': T('qh', [k(1290, [0, 0, 0]), k(1350, bg)]),
  'counter.lower': T('qh', [k(1290, 0), k(1320, 0), k(1400, 1)]),
  'floor.fill': T('qh', [k(1290, 0), k(1340, 0), k(1420, 1)]),
  'carpet.extend': T('qh', [k(1290, 1), k(1340, 1), k(1410, KNOB.carpetEnd)]),
  'post.dither': T('qh', [k(1290, 0.3), k(1350, KNOB.ditherC8)]),
  'wall.tint': T('qh', [k(1290, KNOB.wallTint), k(1350, KNOB.wallTintC8)]),
  'glim.sprite': T('step', [k(1290, 0), k(1380, 1)]),
  'glim.view': T('step', [k(1290, 0), k(1449, 1), k(1450, 2)]),
  'glim.fillStage': T('linear', [k(1290, 0), ...FILL.map(([f, v]) => k(f, v))]),
  'post.exposure': T('qh', [k(1290, KNOB.exposureHold), k(1485, KNOB.exposureHold), k(1497, KNOB.exposureEnd)]),
  'post.vignette': T('qh', [k(1290, 0.25), k(1485, 0.25), k(1497, 0)]),
};

const tracks = {};
for (const [n, t] of Object.entries(T7)) tracks['c7.' + n] = t;
for (const [n, t] of Object.entries(T8)) tracks['c8.' + n] = t;
const cuts = [c7, c8];
const dry = process.argv.includes('--dry');

function write() {
  let text = fs.readFileSync(TL_PATH, 'utf8');   // 쓰기 직전에 다시 읽기
  const lines = text.split('\n');
  const mineTrack = (l) => MINE.some((c) => l.trimStart().startsWith(`"${c}.`));
  const mineCut = (l) => MINE.some((c) => new RegExp(`^\\{\\s*"id":\\s*"${c}"`).test(l.trimStart()));
  const out = lines.filter((l) => !mineTrack(l) && !mineCut(l));
  const ci = out.findIndex((l) => l.startsWith('  "cuts": ['));
  if (ci < 0) throw new Error('timeline.json 에 cuts 배열이 없다(INTRO3B 이후 전제)');
  let ce = ci + 1; while (!out[ce].startsWith('  ]')) ce++;
  out.splice(ce, 0, ...cuts.map((c) => '    ' + JSON.stringify(c)));
  ce += cuts.length;
  for (let i = ci + 1; i < ce; i++) out[i] = out[i].replace(/,\s*$/, '') + (i < ce - 1 ? ',' : '');
  const ti = out.findIndex((l) => l.startsWith('  "tracks": {'));
  out.splice(ti + 1, 0, ...Object.entries(tracks).map(([n, v]) => `    "${n}": ${JSON.stringify(v)},`));
  text = out.join('\n');
  const parsed = JSON.parse(text);
  resolveTimeline(parsed);
  if (!dry) fs.writeFileSync(TL_PATH, text);
  return parsed;
}
const parsed = write();
const R = resolveTimeline(parsed);
console.log(JSON.stringify({ dry, cuts: R.cutTable, frames: R.meta.frames, tracks: Object.keys(tracks).length, bgLinear: bg }, null, 1));
