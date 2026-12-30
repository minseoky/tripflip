// 서사 컷 모듈(순수): 인트로·엔딩·사망 카드·보스 대사·막 쪽지를 data/flavor.json·data/bosses.json 에서 고른다.
// 본 기록은 settings.tutorialSeen(키 CUT_INTRO / CUT_END) 에 남긴다 — 세이브 스키마는 그대로.
export const CUT_INTRO = 'cutIntro';
export const CUT_END = 'cutEnd';
export const CUT_BOSS = 'cutBoss'; // 보스별 키: cutBoss + 영숫자 id (예: cutBossslimecroupier)

import { measureText, wrapText } from './text.js';

const arr = (v) => (Array.isArray(v) ? v : []);
const str = (v) => (typeof v === 'string' ? v : '');

/** ?debug=1 스모크(QA 봇)가 서사 컷에 막히지 않도록: 디버그 페이지는 window.__tfStory 를 켜야 컷이 뜬다(튜토리얼의 __tfTutorial 과 같은 방식). */
export const cutsMuted = (ctx) => !!(ctx && ctx.debug) && typeof window !== 'undefined' && !window.__tfStory;

export const bossKey = (bossId) => `${CUT_BOSS}${String(bossId).replace(/^BOSS_/, '').replace(/[^A-Za-z0-9]/g, '')}`.slice(0, 24);
export const seenCut = (settings, key) => !!(settings && settings.tutorialSeen && settings.tutorialSeen[key] === true);
export const seenCutPatch = (settings, key) => ({ tutorialSeen: { ...((settings && settings.tutorialSeen) || {}), [key]: true } });

/** 첫 런 시작 컷 장면: [{ bg?, portrait?, who?, lines[] }]. */
export function introScenes(flavor) {
  const sc = arr(flavor && flavor.intro && flavor.intro.scenes);
  return sc.map((s) => ({ bg: s.bg || null, portrait: s.portrait || null, who: s.who || null, lines: arr(s.lines).map(str).filter(Boolean) })).filter((s) => s.lines.length);
}

/** 엔딩 컷: 하우스 격파 직후. 장면 하나(검은 벨벳)에 줄을 차례로 보여 준다 — 종족 한 줄 + (도즈 1 이상이면) 후일담 첫 줄. */
export function endingBeats(flavor, { speciesId, dose = 0, showTitle = true } = {}) {
  const e = (flavor && flavor.ending) || {};
  const beats = arr(e.victory && e.victory.lines).map((text) => ({ text, kind: 'line' }));
  const sp = flavor && flavor.speciesVictory && flavor.speciesVictory[speciesId];
  if (sp) beats.push({ text: sp, kind: 'species' });
  const ep = e.epilogues ? Object.values(e.epilogues).filter((x) => dose >= (x.minDose || 0)).sort((a, b) => (b.minDose || 0) - (a.minDose || 0))[0] : null;
  if (ep && arr(ep.lines)[0]) beats.push({ text: ep.lines[0], kind: 'epilogue', title: showTitle ? ep.title || '' : '' });
  return beats;
}

/** TXT1c(결정 ④): v2 전투·결과가 읽는 보스 목록 — v2 데이터(data/v2/bosses.json, ctx.raw2)가 있으면 그것, 없으면 v1 파일. v1 데이터는 고치지 않고 읽는 쪽만 바꾼다. */
export const bossesOf = (ctx, v2 = true) => (v2 && ctx && ctx.raw2 && ctx.raw2.bosses && ctx.raw2.bosses.bosses) || (ctx && ctx.raw && ctx.raw.bosses && ctx.raw.bosses.bosses) || [];

/** 대표 보스 정의(다개체 보스의 개체 → 대표). 없으면 null. */
export function bossRep(bosses, enemyId) {
  const list = arr(bosses);
  return list.find((b) => b.id === enemyId && b.lines) || list.find((b) => arr(b.party).includes(enemyId) && b.lines) || null;
}

/** 보스 전투 시작: { name, who, scene, quote } — 대사 없으면 null. */
export function bossIntro(bosses, enemyId) {
  const b = bossRep(bosses, enemyId);
  if (!b || !b.lines || !b.lines.intro) return null;
  return { id: b.id, name: b.name, portrait: b.portrait || null, quote: b.lines.intro, scene: b.lines.scene || '' };
}

/** 페이즈 전환·아군 쓰러짐·격파 대사: kind = 'phase2'|'phase3'|'ally'|'edge'|'death'|'win'. */
export function bossLine(bosses, enemyId, kind) {
  const b = bossRep(bosses, enemyId);
  const text = b && b.lines && b.lines[kind];
  return text ? { id: b.id, name: b.name, portrait: b.portrait || null, text } : null;
}

const pick = (list, seed) => (list.length ? list[Math.abs(seed | 0) % list.length] : '');

/**
 * 사망 카드(결과 화면 상단): 두 줄. 1) 쓰러뜨린 쪽의 한마디(보스 > 정예 > 막 문구) 2) 종족의 "다음 생에" 한 줄.
 * memo = { bossId?, kind? } — 전투 화면이 남긴 직전 전투 메모(새로 고침 뒤엔 없음 → 막 문구).
 */
export function deathCard(flavor, bosses, { speciesId, act = 1, seed = 0 } = {}, memo = null) {
  const d = (flavor && flavor.deathLines) || {};
  let first = '';
  let who = '';
  if (memo && memo.bossId) {
    const b = bossLine(bosses, memo.bossId, 'win');
    if (b) { first = b.text; who = b.name; }
  }
  if (!first && memo && memo.kind === 'elite') first = pick(arr(d.byElite), seed);
  if (!first) first = pick(arr(d.byAct && d.byAct[`ACT_${act}`]), seed);
  const second = pick(arr(d.bySpecies && d.bySpecies[speciesId]), seed >> 3);
  return { who, lines: [first, second].filter(Boolean) };
}

/** 다음 막 시작 화면의 하우스 쪽지(1막은 없음). 직전 막에서 쓰러뜨린 보스(prevBossId) 별 문구 > 막 공통 문구(옛 세이브·보스 모름). */
export const actNote = (flavor, actId, prevBossId = null) => {
  const b = flavor && flavor.actBridge;
  const base = str(b && b[actId]);
  return base ? str(prevBossId && b.byPrevBoss && b.byPrevBoss[prevBossId]) || base : ''; // 쪽지가 없는 막(1막)은 비어 있다
};

/** 막 소개 화면 문구: { lines: 막 공통(보스 비특정) 문장들, bossLine: 이번 막 실제 보스 한 줄('' 이면 없음) }. */
export const actIntroLines = (flavor, actId, { bossId = null } = {}) => {
  const it = flavor && flavor.actIntro && flavor.actIntro[actId];
  return { lines: arr(it && it.lines).slice(0, 2), bossLine: str(it && bossId && it.byBoss && it.byBoss[bossId]) };
};

/** 허브 팁: 규칙 팁과 세계관 조각을 번갈아(시간 슬롯 기준) 하나 고른다. */
export function hubTip(flavor, slot) {
  const rules = arr(flavor && flavor.tips);
  const lore = arr(flavor && flavor.loreTips);
  if (!rules.length && !lore.length) return '';
  if (lore.length && (slot % 3 === 2 || !rules.length)) return lore[Math.floor(slot / 3) % lore.length];
  return rules[(slot - Math.floor(slot / 3)) % rules.length];
}

/** 어절(공백) 단위 줄바꿈 — 한글 글자 단위 wrapText 가 "멈/춘다" 처럼 단어를 가르는 것을 피한다(서사 문구용). 한 어절이 너무 길면 wrapText 로 폴백. */
export function wrapWords(text, maxWidth, font = 'md') {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(' ').filter(Boolean)) {
      if (measureText(word, font) > maxWidth) {
        if (line) { out.push(line); line = ''; }
        const parts = wrapText(word, maxWidth, font);
        out.push(...parts.slice(0, -1));
        line = parts[parts.length - 1] || '';
        continue;
      }
      const next = line ? `${line} ${word}` : word;
      if (measureText(next, font) <= maxWidth) line = next;
      else { out.push(line); line = word; }
    }
    out.push(line);
  }
  return out;
}
