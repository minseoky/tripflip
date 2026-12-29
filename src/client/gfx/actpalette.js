// UIQ2 막별 팔레트 getter(순수). 값은 data/v2/act_palette.json 의 복사본(actpalette_data.js)이고,
// ambience·지도·위젯이 막 색을 여기서만 읽는다. 알 수 없는 막은 1막으로 접는다. 모든 색은 trip32 인덱스.
import { ACT_PALETTE_DATA } from './actpalette_data.js';

export const ACT_PALETTE = ACT_PALETTE_DATA;
export const ACT_COUNT = 4;

const clampAct = (act) => Math.max(1, Math.min(ACT_COUNT, Math.floor(Number(act)) || 1));
const clampIdx = (n, len) => Math.max(0, Math.min(len - 1, Math.floor(n) || 0));
/** 전투 kind('combat'|'normal'|'elite'|'boss') → 팔레트 칸 이름. */
export const kindKey = (kind) => (kind === 'boss' ? 'boss' : kind === 'elite' ? 'elite' : 'normal');

/** 막 팔레트 전체 기술자(읽기 전용). */
export function actPalette(act) { return ACT_PALETTE.acts[String(clampAct(act))]; }

/** 전투 배경 에셋 id(보스는 far 변형 id — 같은 막의 mid/near 는 normal 을 그대로 쓴다). */
export function bgIdFor(act, kind = 'normal') { return actPalette(act).bg[kindKey(kind)]; }
/** 막의 기본 전투 배경 id(mid/near 용). */
export function baseBgFor(act) { return actPalette(act).bg.normal; }
/** 지도 배경 id. */
export function mapBgFor(act) { return actPalette(act).map; }
/** 패널 프레임 에셋 id / 색(외곽·안쪽 인덱스). */
export function frameFor(act, kind = 'normal') { return actPalette(act).frame[kindKey(kind)]; }
export function frameColors(act, kind = 'normal') { return actPalette(act).frameColors[kindKey(kind)]; }
/** 허브·메타 중립 팔레트({ bg, frame, frameColors, primary, … }). */
export function metaPalette(which = 'hub') { return ACT_PALETTE.meta[which]; }

/** 층 단계(0..3)별 하늘 틴트·지평선 [색, 알파]. */
export function skyTint(act, stage) { const a = actPalette(act).sky; return a[clampIdx(stage, a.length)]; }
export function horizonTint(act, stage) { const a = actPalette(act).horizon; return a[clampIdx(stage, a.length)]; }
/** 정예 변형 { sky:[색,알파], horizon, glow, strip }. */
export function elitePalette(act) { return actPalette(act).elite; }
/** 보스 단계별 틴트 [색, 알파]. */
export function bossPhaseTint(act, phase) { const a = actPalette(act).bossPhase; return a[clampIdx(phase, a.length)]; }
/** 보스 고유 오버레이 { kind, color }. */
export function bossPattern(act) { return actPalette(act).bossPattern; }
