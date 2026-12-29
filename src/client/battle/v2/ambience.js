// 전투 배경 연출 변형(FX25 공간적 진행감): 같은 에셋(bg_actN) 위에 코드로 얹는 색온도·원경·비네트·보스 오버레이.
//  · 막 안에서 층이 오를수록 4단계(stage 0~3)로 하늘 색온도·지평선 번짐·원경 능선이 바뀐다
//  · 엘리트 = 붉은 틴트 + 테두리 어둠, 보스 = 어두운 팔레트 + 막별 고유 오버레이(단계 전환마다 팔레트 이동)
//  · 높은 열기(≥7) = 마젠타 숨쉬기 틴트, ≥9 = 원경 1~2px 진동(느린 사인, 점멸 아님)
// 계산(ambienceFor)은 순수 함수(단위 테스트), 그리기만 캔버스를 만진다. 효과 줄이기에서는 정적(움직임·숨쉬기 없음).
// 가독성: 오버레이는 배경 층 위·지면 띠 아래에만 그리고(UI·코인·적은 그 위), 알파 상한(MAX_ALPHA)을 둔다.
import { PAL } from '../../text.js';
import { bgIdFor, baseBgFor, frameFor, frameColors, skyTint, horizonTint, elitePalette, bossPhaseTint, bossPattern } from '../../gfx/actpalette.js';

export const STAGES = 4;
export const SKY_BOTTOM = 240; // 지면 띠가 시작하는 y — 오버레이는 이 위쪽만
export const MAX_ALPHA = 0.3; // 한 겹 틴트의 상한(비네트 제외)
export const VIGNETTE_MAX = 0.85;

/** 막 안의 층 → 0..3. row 1 = 첫 전투. 보스방(row = rows)은 boss 변형이 따로 있어 이 함수를 쓰지 않는다. */
export function floorStage(row, rows) {
  if (!(rows > 2) || !(row >= 1)) return 0;
  const p = Math.max(0, Math.min(1, (row - 1) / (rows - 2)));
  return Math.min(STAGES - 1, Math.floor(p * STAGES));
}

// 막별 틴트·지평선·정예·보스 색은 data/v2/act_palette.json(UIQ2) 에서 gfx/actpalette.js 로 읽는다.
// stage 별 [팔레트 인덱스, 알파] — 1막 청록 → 보라 → 마젠타 → 주황, 2막 아침 시안 → 노을, 3막 시안·라임 유리, 4막 plum → 금.
const RIDGE = [4, 9, 16, 26]; // 원경 능선 높이(px)

/** 순수: 이 전투의 배경 변형 기술자. { act, row, rows, kind('combat'|'elite'|'boss'), phase, heat } */
export function ambienceFor({ act = 1, row = 1, rows = 8, kind = 'combat', phase = 0, heat = 0 } = {}) {
  const a = Math.max(1, Math.min(4, act));
  const stage = floorStage(row, rows);
  const boss = kind === 'boss';
  const elite = kind === 'elite';
  const ph = Math.max(0, Math.min(3, phase));
  const el = elitePalette(a);
  const sky = boss ? bossPhaseTint(a, ph) : elite ? el.sky : skyTint(a, stage);
  const hz = boss ? [bossPhaseTint(a, ph)[0], 0.2] : horizonTint(a, stage);
  const pat = bossPattern(a);
  return {
    act: a, stage, kind: boss ? 'boss' : elite ? 'elite' : 'normal', phase,
    bg: bgIdFor(a, boss ? 'boss' : 'normal'), // 보스는 far 변형(bg_actN_boss), mid/near 는 막 기본 세트 — 정예는 기본 세트 그대로
    baseBg: baseBgFor(a),
    frame: frameFor(a, boss ? 'boss' : elite ? 'elite' : 'normal'),
    // 무대 테두리선 색 [바깥, 안쪽] — 보스는 안쪽이 단계 색으로 바뀐다(act_palette 의 frameColors + bossPhase)
    rim: boss ? [frameColors(a, 'boss')[0], bossPhaseTint(a, ph)[0]] : frameColors(a, elite ? 'elite' : 'normal'),
    sky: { color: sky[0], alpha: Math.min(MAX_ALPHA, sky[1]) },
    horizon: { color: elite ? el.horizon : hz[0], alpha: hz[1] },
    ridge: a === 3 && !boss ? 0 : RIDGE[boss ? 3 : stage], // 3막은 실내(성당)라 능선이 없다
    // 보스는 비네트를 낮추고(0.8 → 0.55) 대신 far 색 자체(보스 변형 배경)가 말한다. 정예는 비네트 + 막 색 띠.
    vignette: boss ? { color: 0, alpha: 0.55, band: 56 } : elite ? { color: 0, alpha: 0.65, band: 44, glow: el.glow, strip: el.strip } : { color: 0, alpha: stage === 0 ? 0.12 : 0.18 + stage * 0.02, band: 28 },
    pattern: boss ? pat.kind : null,
    patternColor: pat.color,
    heat: heat >= 7 ? { color: 9, alpha: 0.05 + 0.02 * Math.min(4, heat - 7), vib: heat >= 9 ? 2 : 1 } : null,
  };
}

const hash = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };

/** 원경 진동(px): 열기 7 이상. 느린 사인(주기 ≈ 0.8초). reduceFx 면 0. */
export const heatVibe = (a, t, reduceFx) => (!a.heat || reduceFx ? 0 : Math.round(Math.sin(t / 7.5) * a.heat.vib));

function fillAlpha(g, color, alpha, x, y, w, h) {
  if (alpha <= 0.004 || w <= 0 || h <= 0) return;
  const prev = g.globalAlpha;
  g.globalAlpha = prev * alpha;
  g.fillStyle = PAL[color];
  g.fillRect(x, y, w, h);
  g.globalAlpha = prev;
}

/** far 층 위·mid 층 아래: 원경 능선(층이 오를수록 높고 뾰족). */
export function drawRidge(g, a, t, { reduceFx = false } = {}) {
  if (!a.ridge) return;
  const amp = a.ridge;
  const jag = a.act === 2 ? 0.3 : 0.75 + a.stage * 0.08; // 2막 사막은 부드러운 언덕, 나머지는 뾰족
  const seed = a.act * 31 + a.stage;
  const drift = reduceFx ? 0 : Math.round(t / 12);
  const prev = g.globalAlpha;
  g.fillStyle = PAL[a.kind === 'elite' ? 6 : 2];
  g.globalAlpha = prev * 0.55;
  for (let x = 0; x < 640; x += 4) {
    const u = (x + drift) / 640;
    const wave = Math.sin(u * 6.28 * 2 + seed) * 0.5 + Math.sin(u * 6.28 * 5 + seed * 2) * 0.25;
    const h = Math.max(2, Math.round(amp * (0.55 + wave * 0.45) + hash(Math.floor((x + drift) / 8) + seed) * amp * jag * 0.4));
    g.fillRect(x, SKY_BOTTOM - h, 4, h);
  }
  g.globalAlpha = prev;
}

function drawPattern(g, a, t, reduceFx) {
  const tt = reduceFx ? 0 : t;
  if (a.pattern === 'spores') {
    for (let i = 0; i < 28; i++) {
      const x = Math.round((hash(i + 1) * 640 + Math.sin((tt + i * 20) / 50) * 6) % 640);
      const y = SKY_BOTTOM - 8 - Math.round((hash(i + 91) * 180 + tt * (0.3 + 0.1 * (i % 4))) % 178);
      fillAlpha(g, a.patternColor, 0.35, x, y, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
    }
  } else if (a.pattern === 'beams') {
    for (let i = 0; i < 5; i++) {
      const x = Math.round(70 + i * 120 + (reduceFx ? 0 : Math.sin(tt / 90 + i) * 10));
      fillAlpha(g, a.patternColor, 0.07, x, 52, 12, SKY_BOTTOM - 52);
      fillAlpha(g, a.patternColor, 0.05, x + 12, 52, 6, SKY_BOTTOM - 52);
    }
  } else if (a.pattern === 'scan') {
    for (let y = 52; y < SKY_BOTTOM; y += 4) fillAlpha(g, 0, 0.1, 0, y, 640, 1);
    for (let i = 0; i < 2; i++) {
      const y = 60 + Math.round((tt * 0.4 + i * 85) % 170);
      fillAlpha(g, a.patternColor, 0.09, 0, y, 640, 3);
    }
  }
}

/** 지면 띠 아래·배경 위: 하늘 틴트 · 지평선 번짐 · (보스) 고유 오버레이 · 열기 틴트 · 비네트. */
export function drawAmbience(g, a, t, { reduceFx = false } = {}) {
  const top = 52; // HUD 바 아래
  fillAlpha(g, a.sky.color, a.sky.alpha, 0, top, 640, SKY_BOTTOM - top);
  for (let i = 0; i < 5; i++) fillAlpha(g, a.horizon.color, (a.horizon.alpha * (i + 1)) / 5, 0, SKY_BOTTOM - 44 + i * 9, 640, 9);
  drawPattern(g, a, t, reduceFx);
  if (a.heat) {
    const breathe = reduceFx ? 1 : 0.8 + 0.2 * Math.sin(t / 24);
    fillAlpha(g, a.heat.color, a.heat.alpha * breathe, 0, top, 640, SKY_BOTTOM - top);
  }
  fillAlpha(g, a.rim[1], 0.55, 0, top, 640, 1); // 무대 윗 테두리선 — 막·정예·보스 프레임 색(UIQ2)
  const v = a.vignette;
  const pulse = a.kind === 'elite' && !reduceFx ? 0.06 * Math.sin(t / 24) : 0;
  const steps = 4;
  for (let i = 0; i < steps; i++) {
    const w = Math.round((v.band * (steps - i)) / steps);
    const al = Math.min(VIGNETTE_MAX, (v.alpha + pulse) / steps);
    fillAlpha(g, v.color, al, 0, top, w, SKY_BOTTOM - top);
    fillAlpha(g, v.color, al, 640 - w, top, w, SKY_BOTTOM - top);
  }
  if (v.glow !== undefined) { // 엘리트: 어둠 안쪽의 막 색 테두리선 + 상단 바 아래 2px 띠(UIQ2: 색은 act_palette 의 elite.glow/strip)
    fillAlpha(g, v.glow, 0.3, v.band, top, 2, SKY_BOTTOM - top);
    fillAlpha(g, v.glow, 0.3, 640 - v.band - 2, top, 2, SKY_BOTTOM - top);
    fillAlpha(g, v.strip, 0.55, 0, top, 640, 2);
  }
}
