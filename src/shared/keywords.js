// 키워드 탐지(순수): 코인·유물·이벤트 텍스트에서 data/keywords.json 의 이름·별칭을 찾는다.
// 조사·어미("취약을", "예지한다")는 허용하고 다른 한글/영문이 이어지면("취약점") 무시한다. 최장 일치. scan:false 항목은 건너뛴다.
// 구조는 rlyeh 의 keywords.js 를 참고해 TRIPFLIP 용으로 새로 썼다.

export const PANEL_MAX = 5;
const CATEGORY_RANK = { status: 0, term: 1, tag: 2, intent: 3 };
export const CATEGORY_LABEL = Object.freeze({ status: '상태 이상', term: '용어', tag: '태그', intent: '적 의도' });
export const CATEGORY_ORDER = Object.freeze(['status', 'term', 'tag', 'intent']);

// 키워드 뒤에 붙을 수 있는 조사·어미
const SUFFIXES = ['으로는', '시킨다', '시키고', '으로', '에게', '에서', '에는', '까지', '마다', '이면', '하면', '한다', '하는', '하고', '하며', '시켜', '로는', '된다', '되는', '처럼', '보다', '부터',
  '이다', '이며', '에도', '해요', '돼요', '했다', '당',
  '은', '는', '이', '가', '을', '를', '에', '의', '로', '와', '과', '도', '만', '면', '시', '할', '한', '된', '되', '해', '된'].sort((a, b) => b.length - a.length);

export const isLetter = (ch) => !!ch && /[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z]/.test(ch);

const compiled = new WeakMap();
function compile(dict) {
  const list = Array.isArray(dict) ? dict : (dict && dict.keywords) || [];
  let c = compiled.get(list);
  if (c) return c;
  const cands = [];
  for (const k of list) if (k.scan !== false) for (const n of [k.name, ...(k.aliases || [])]) if (n) cands.push({ id: k.id, text: n });
  cands.sort((a, b) => b.text.length - a.text.length);
  const byFirst = new Map();
  for (const cd of cands) {
    const f = cd.text[0];
    if (!byFirst.has(f)) byFirst.set(f, []);
    byFirst.get(f).push(cd);
  }
  c = { list, byFirst, byId: new Map(list.map((k) => [k.id, k])), cache: new Map() };
  compiled.set(list, c);
  return c;
}

/** end 위치 뒤가 단어 경계(끝·비문자·조사/어미 + 경계)인가. */
export function boundaryAfter(text, end) {
  if (end >= text.length) return true;
  if (!isLetter(text[end])) return true;
  for (const s of SUFFIXES) {
    if (text.startsWith(s, end) && (end + s.length >= text.length || !isLetter(text[end + s.length]))) return true;
  }
  return false;
}

/** 모든 등장 위치: [{id, start, end}] (겹침 없음, 등장 순, 같은 id 도 여러 번). 결과는 텍스트별로 캐시된다(읽기 전용). */
export function findKeywordSpans(text, dict) {
  if (typeof text !== 'string' || !text) return [];
  const c = compile(dict);
  const hit0 = c.cache.get(text);
  if (hit0) return hit0;
  const out = [];
  let i = 0;
  while (i < text.length) {
    const cands = c.byFirst.get(text[i]);
    let hit = null;
    if (cands && !isLetter(text[i - 1])) {
      for (const cd of cands) {
        if (text.startsWith(cd.text, i) && boundaryAfter(text, i + cd.text.length)) { hit = cd; break; }
      }
    }
    if (hit) { out.push({ id: hit.id, start: i, end: i + hit.text.length }); i += hit.text.length; } else i++;
  }
  if (c.cache.size > 4000) c.cache.clear();
  c.cache.set(text, out);
  return out;
}

/** id 당 첫 등장만, 등장 순. */
export function findKeywords(text, dict) {
  const seen = new Set();
  const out = [];
  for (const h of findKeywordSpans(text, dict)) {
    if (seen.has(h.id)) continue;
    seen.add(h.id);
    out.push(h);
  }
  return out;
}

/** 패널용 정렬: 상태 > 용어 > 태그 > 의도, 같은 분류는 등장 순. 최대 max 개. 사전 항목을 돌려준다. */
export function rankKeywords(hits, dict, max = PANEL_MAX) {
  const { byId } = compile(dict);
  return hits
    .map((h, order) => ({ k: byId.get(h.id), order }))
    .filter((x) => x.k)
    .sort((a, b) => (CATEGORY_RANK[a.k.category] ?? 9) - (CATEGORY_RANK[b.k.category] ?? 9) || a.order - b.order)
    .slice(0, max)
    .map((x) => x.k);
}

/**
 * 줄바꿈된 줄들(wrapText 결과)을 키워드 구간으로 나눈다. fullText 의 span 을 줄 안 글자 위치에 대응시킨다(wrap 이 줄 끝 공백을
 * 지우므로 글자 단위 커서로 맞춘다). 반환: 줄마다 [[문자열, 강조 여부], …].
 */
export function segmentLine(lines, fullText, spans) {
  const mark = new Uint8Array(fullText.length);
  for (const s of spans) for (let i = s.start; i < s.end && i < mark.length; i++) mark[i] = typeof s.id === 'string' && s.id.startsWith('coin:') ? 2 : 1; // FX32: 코인 이름 참조는 2('coin')
  let cur = 0;
  return lines.map((line) => {
    const segs = [];
    for (const ch of line) {
      while (cur < fullText.length && !fullText.startsWith(ch, cur) && /\s/.test(fullText[cur])) cur++;
      const ok = cur < fullText.length && fullText.startsWith(ch, cur); // FX32: 🔥 같은 서로게이트 쌍 글자는 UTF-16 두 칸 — 한 글자씩 비교하면 그 뒤 구간이 전부 어긋난다
      const m = ok ? mark[cur] : 0;
      const hi = m === 2 ? 'coin' : !!m;
      if (ok) cur += ch.length;
      const last = segs[segs.length - 1];
      if (last && last[1] === hi) last[0] += ch;
      else segs.push([ch, hi]);
    }
    return segs;
  });
}

/** 키워드 구간과 코인 이름 구간을 합친다: 겹치면 코인 이름이 이기고(더 구체적), 등장 순. */
function mergeSpans(kw, coin) {
  if (!coin.length) return kw;
  const keep = kw.filter((k) => !coin.some((c) => k.start < c.end && c.start < k.end));
  return [...keep, ...coin].sort((a, b) => a.start - b.start);
}
const uniqById = (spans) => { const seen = new Set(); return spans.filter((h) => !seen.has(h.id) && seen.add(h.id)); };

/** 사전 인덱스(클라이언트 ctx.keywords). coinRefs = createCoinRefs(코인 목록)|null. */
export function createKeywordIndex(raw, coinRefs = null) {
  const list = (Array.isArray(raw) ? raw : (raw && raw.keywords) || []).map((k) => ({ aliases: [], ...k }));
  const map = new Map(list.map((k) => [k.id, k]));
  const byStatus = new Map(list.filter((k) => k.statusKey).map((k) => [k.statusKey, k]));
  return {
    list,
    get: (id) => map.get(id) || null,
    /** 상태 키(strength…) → 사전 항목. */
    status: (key) => byStatus.get(key) || null,
    byCategory: (cat) => list.filter((k) => k.category === cat),
    spans: (text) => (coinRefs ? mergeSpans(findKeywordSpans(text, list), coinRefs.spans(text)) : findKeywordSpans(text, list)),
    hits: (text) => (coinRefs ? uniqById(mergeSpans(findKeywordSpans(text, list), coinRefs.spans(text))) : findKeywords(text, list)),
    /** FX32: 코인 이름 참조 탐지기(없으면 null) — 구간 id 는 'coin:<코인ID>'. */
    coinRefs,
    /** 여러 텍스트에서 우선순위로 정렬한 사전 항목 배열. */
    find: (text, max = PANEL_MAX) => rankKeywords(findKeywords(Array.isArray(text) ? text.join('\n') : text, list), list, max),
  };
}
