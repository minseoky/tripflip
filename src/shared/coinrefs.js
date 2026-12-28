// 코인 이름 참조 탐지(FX32, 순수): 유물·이벤트·키워드·코인 면 문구에 나오는 "코인 이름"(납 조각·나쁜 기운 …)을 찾는다.
// 키워드와 같은 모양의 구간 {id:'coin:<코인ID>', coinId, start, end} 을 돌려줘 같은 밑줄·패널 경로를 탄다.
// 이름은 일반 낱말과 겹치기 쉬워서(집게·탈피·후광·쉿 …) 문맥 조건을 건다 — 아래 contextOf 가 정본이다.
import { isLetter, boundaryAfter } from './keywords.js';

export const COIN_REF_PREFIX = 'coin:';
export const isCoinRefId = (id) => typeof id === 'string' && id.startsWith(COIN_REF_PREFIX);
export const coinIdOfRef = (id) => id.slice(COIN_REF_PREFIX.length);

/** 일반 낱말과 글자가 같은 코인 이름 — 엄격 문맥(따옴표·「」·"… 코인"·괄호 목록)에서만 코인으로 본다(오탐 목록, FX32). 글자 수 ≤3 인 이름도 자동 포함. */
export const PLAIN_WORD_NAMES = Object.freeze(['쉿', '합창', '집게', '탈피', '후광', '징조', '일식', '혜성', '정전기', '소등', '자정', '금고', '가마', '과부하', '방파제', '안전망', '눈덩이', '성냥갑', '도화선', '종이학', '호저', '짝별', '흑점', '북적임', '하울링', '울림통', '릴레이', '버섯차', '산성비', '특이점', '초신성', '곁눈질']);

const QUOTES = [['「', '」'], ["'", "'"], ['"', '"'], ['‘', '’'], ['“', '”']];

/** 어디서든(문맥 없이) 코인으로 보는 이름 — 저주 코인(이름이 길고 일반 문장에 안 나온다). 아래 예외는 문맥을 요구한다. */
export const CURSE_NEEDS_CONTEXT = Object.freeze([]);

function parenGroups(text, nameSet) {
  // "(a·b)" 괄호 묶음 안에서 항목 전체가 코인 이름인 것만 참조 — 적 설명의 "좋은 코인(껍질 방패·그림자 칼날)"·"취약(뒷면 압정·표시된 카드)" 류.
  const out = [];
  const re = /\(([^()]+)\)/g;
  let m;
  while ((m = re.exec(text))) {
    let at = m.index + 1;
    for (const it of m[1].split('·')) {
      const t = it.trim();
      if (nameSet.has(t)) { const a = at + it.indexOf(t); out.push([a, a + t.length]); }
      at += it.length + 1;
    }
  }
  return out;
}

const OPENERS = new Set(['「', "'", '"', '‘', '“']);

/**
 * 표시용: 코인 이름 구간 앞뒤에 「」 를 끼운다(이미 따옴표 안이면 그대로). 반환 { text, spans } — spans 는 새 글자 위치 기준(괄호 포함).
 * 데이터 문구는 바꾸지 않는다 — 그리는 쪽(keywords/layout.js)이 줄바꿈 직전에 부른다.
 */
export function bracketCoinSpans(text, spans) {
  if (!spans.some((s) => isCoinRefId(s.id))) return { text, spans };
  let out = '';
  let at = 0;
  const next = [];
  for (const s of spans) {
    out += text.slice(at, s.start);
    at = s.start;
    if (isCoinRefId(s.id) && !OPENERS.has(text[s.start - 1])) {
      out += '「';
      next.push({ ...s, start: out.length - 1, end: out.length + (s.end - s.start) + 1 });
      out += `${text.slice(s.start, s.end)}」`;
    } else {
      next.push({ ...s, start: out.length, end: out.length + (s.end - s.start) });
      out += text.slice(s.start, s.end);
    }
    at = s.end;
  }
  return { text: out + text.slice(at), spans: next };
}

/** 코인 목록 [{id,name,rarity}] → 탐지기. */
export function createCoinRefs(coins) {
  const list = (coins || []).filter((c) => c && c.id && c.name);
  const byId = new Map(list.map((c) => [c.id, c]));
  const nameSet = new Set(list.map((c) => c.name));
  const plain = new Set(PLAIN_WORD_NAMES);
  const cands = list.map((c) => ({ id: c.id, name: c.name, curse: c.rarity === 'curse', plain: plain.has(c.name) || [...c.name].length <= 3 })).sort((a, b) => b.name.length - a.name.length);
  const byFirst = new Map();
  for (const cd of cands) { const f = cd.name[0]; if (!byFirst.has(f)) byFirst.set(f, []); byFirst.get(f).push(cd); }
  const cache = new Map();

  /** 문맥 종류: 'quote' | 'coinword'(이름 코인) | 'count'(이름 N장) | 'add'(이름 추가) | 'paren' | 'curse'(저주 이름) | null */
  function contextOf(text, s, e, cd, groups) {
    const p = text[s - 1];
    const n = text[e];
    for (const [a, b] of QUOTES) if (p === a && n === b) return 'quote';
    const rest = text.slice(e, e + 24);
    if (/^\s?코인(?![가-힣])|^\s?코인[은는이가을를의도에로과와]/.test(rest)) return 'coinword';
    if (groups.some(([a, b]) => s >= a && e <= b)) return 'paren';
    if (cd.plain) return null;
    if (/^\s\d+장(?![가-힣])|^\s\d+장[은는이가을를의도에로과와]/.test(rest)) return 'count';
    if (/^ 추가(?![가-힣])/.test(rest)) return 'add';
    if (cd.curse) return 'curse';
    return null;
  }

  function spans(text) {
    if (typeof text !== 'string' || !text) return [];
    const hit0 = cache.get(text);
    if (hit0) return hit0;
    const out = [];
    const groups = text.includes('(') ? parenGroups(text, nameSet) : [];
    let i = 0;
    while (i < text.length) {
      const cs = byFirst.get(text[i]);
      let hit = null;
      if (cs && !isLetter(text[i - 1])) {
        for (const cd of cs) {
          const e = i + cd.name.length;
          if (!text.startsWith(cd.name, i)) continue;
          const ctx = contextOf(text, i, e, cd, groups);
          if (!ctx) continue;
          if ((ctx === 'curse' || ctx === 'count' || ctx === 'add' || ctx === 'coinword') && !boundaryAfter(text, e)) continue;
          hit = { cd, ctx, e };
          break;
        }
      }
      if (hit) { out.push({ id: COIN_REF_PREFIX + hit.cd.id, coinId: hit.cd.id, start: i, end: hit.e, ctx: hit.ctx }); i = hit.e; } else i++;
    }
    if (cache.size > 4000) cache.clear();
    cache.set(text, out);
    return out;
  }

  return { list, get: (id) => byId.get(id) || null, has: (id) => byId.has(id), spans, names: nameSet };
}
