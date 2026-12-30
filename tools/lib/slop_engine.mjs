// TXT2b 슬롭 린트 엔진: data/slop_rules.json 의 detector 를 구현한다. (규칙 설명·근거는 docs/SLOP_RULES.md)
// lintRows(rows, rules, { ctx, only }) → { violations, queue, stats }
//  - violations: 기계 판정 위반(심각도 error|warn|info). manual 규칙(S01·S02·S03·S05·S07·S14)은 queue 로만 나간다.
//  - queue: 사람·모델이 기준 질문에 답해야 하는 후보.
import { makeSplitter, endingClass } from './corpus.mjs';
import { lintSlop3 } from './slop3_rules.mjs';

const rxCache = new Map();
const rx = (src, flags = 'u') => {
  const k = `${flags}/${src}`;
  let r = rxCache.get(k);
  if (!r) { r = new RegExp(src, flags); rxCache.set(k, r); }
  return r;
};
const arr = (x) => (Array.isArray(x) ? x : [x]);
const len = (s) => [...s].length;
const JOSA = /(은|는|이|가|을|를|의|에서|에|로|으로|과|와|도|만|까지|부터|처럼|보다|이다|다)$/u;
const contentWords = (s) => s.replace(/[.!?…”’』」“‘『「"'(),·:;]/gu, ' ').split(/\s+/u).map((w) => (w.length > 2 ? w.replace(JOSA, '') : w)).filter((w) => w.length >= 2);
const KOR_NUM = /(하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열|한|두|세|네)\s*(번째|번|개|장|배|명|칸)?/u;
const EFFECT_WHITELIST = /없음|뒤집기|뒤집어요|제거|없애요|복제|변화 없|서로 바뀌/u; // FX58: 소모품 해요체("뒤집어요"·"없애요") // TXT1c: "효과가 서로 바뀌어요"(깨진 거울)는 수치가 없는 것이 맞는 효과(TXT1b2 제안)
// metaphor_in_system 의 단어 중 부분 문자열로 오탐이 나는 것은 정규식으로 좁힌다(근거: docs/SLOP_RULES.md §8 TXT2b)
const METAPHOR_OVERRIDE = {
  울: '(?<![가-힣])울(?=[어며고었다음])|우는',
  웃: '(?<![가-힣])웃(?=[음는고어으며다기])',
  춤: '(?<![가-힣])춤|춤을 춘',
  꿈: '(?<![가-힣])꿈(?!틀)',
  '별빛(?! 조각)': '별빛(?!\\s*(조각|\\d|\\$\\{)|$)',
};

export function groupsOfKind(rules, kind) {
  const out = new Set();
  for (const [g, pats] of Object.entries(rules.kinds)) {
    for (const p of pats) {
      if (p === kind || (p.endsWith('*') && kind.startsWith(p.slice(0, -1)))) out.add(g);
    }
  }
  return out;
}

export function buildContext(rules, corpusRows) {
  // 항목 이름(v2 범위, 3자 이상)은 S22·S25 에서 제거하고 검사한다(이름 안의 단어는 면제).
  const names = new Set();
  for (const r of corpusRows) if (r.scope === 'v2' && r.name && len(r.name) >= 3 && /^(flavor:(coin|relic|item|enemy|boss|species|job)|system:keyword)$/u.test(r.kind)) names.add(r.name);
  const sorted = [...names].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'));
  const nameRe = sorted.length ? new RegExp(sorted.join('|'), 'gu') : null;
  return { nameRe, splitter: makeSplitter(rules) };
}

const stripNames = (text, ctx, own) => {
  let t = text;
  if (own) t = t.split(own).join(' ');
  return ctx.nameRe ? t.replace(ctx.nameRe, ' ') : t;
};

export function lintRows(rows, rules, opts = {}) {
  const ctx = opts.ctx;
  const L = rules.lexicons;
  const only = opts.only ? new Set(opts.only) : null;
  const { sentences, unquote } = ctx.splitter;
  const quotedRe = rx(rules.quoted_span, 'gu');
  const ruleById = Object.fromEntries(rules.rules.map((r) => [r.id, r]));
  const violations = [];
  const queue = [];
  const stats = {};

  const want = (id) => !only || only.has(id);
  const sevFor = (rule, groups) => {
    if (rule.applies.some((a) => groups.has(a))) return rule.severity;
    if ((rule.warn_in || []).some((a) => groups.has(a))) return 'warn';
    return null;
  };
  const push = (id, sev, row, evidence, sentence) => violations.push({
    rule: id, severity: sev, kind: row.kind, src: row.src, key: row.key, id: row.id, name: row.name, line: row.line ?? null, scope: row.scope,
    text: row.text, ...(sentence ? { sentence } : {}), evidence,
  });
  const enqueue = (id, row, evidence) => queue.push({ rule: id, name: ruleById[id].name, question: ruleById[id].detector.question || null, kind: row.kind, src: row.src, key: row.key, id: row.id, text: row.text, evidence });

  // ---- 사전 계산 ----
  for (const r of rows) {
    r._g = groupsOfKind(rules, r.kind);
    r._sents = sentences(r.text);
    r._lens = r._sents.map(len);
    r._plain = unquote(r.text);
    r._psents = sentences(r._plain).filter((s) => s.trim());
    r._quotes = [...r.text.matchAll(quotedRe)].map((m) => [m.index, m.index + m[0].length]);
  }
  const inQuote = (r, idx) => r._quotes.some(([a, b]) => idx >= a && idx < b);
  const worldCounts = (text, own) => {
    const t = own ? text.split(own).join(' ') : text;
    const counts = {};
    for (const [w, p] of Object.entries(L.world_keyword_regex)) {
      const c = (t.match(rx(p, 'gu')) || []).length;
      if (c) counts[w] = c;
    }
    return counts;
  };

  // ---- 행 단위 ----
  for (const r of rows) {
    const g = r._g;
    const t = r.text;
    const gate = (id) => (want(id) ? sevFor(ruleById[id], g) : null);

    // S01 가짜 철학 · S02 억지 비유 · S03 인위적 역설 (manual 큐)
    for (const [id, ref] of [['S01', 'fake_philosophy_regex'], ['S02', 'forced_metaphor_regex'], ['S03', 'paradox_regex']]) {
      if (!gate(id)) continue;
      const hit = [];
      for (const p of arr(L[ref])) {
        const re = rx(p);
        const m = t.match(re) || r._sents.map((s) => s.match(re)).find(Boolean);
        if (m) hit.push({ pattern: p, match: m[0] });
      }
      if (hit.length) enqueue(id, r, hit);
    }

    // S04 추상 관념 목적어
    if (gate('S04')) {
      const re = rx(L.abstract_as_object, 'gu');
      const own = r.name ? t.split(r.name).join(' '.repeat(r.name.length)) : t;
      for (const m of own.matchAll(re)) {
        // 시간·기억은 '준비 시간은'·'기억은 안 난다'처럼 구체 뜻으로도 쓰여 오탐이 많다 → warn 으로만 보고
        const weak = /^(시간|기억)/u.test(m[0]);
        const sev = weak || inQuote(r, m.index) ? 'warn' : gate('S04');
        push('S04', sev, r, { match: m[0], inQuote: inQuote(r, m.index), ...(weak ? { weak: true } : {}) });
        break;
      }
    }

    // S05 불필요한 초현실 (manual 큐): 3문장, 문장 사이 공통 내용어가 없고 각 문장이 6자 이상인 플레이버
    if (gate('S05') && r._sents.length === 3 && r._lens.every((l) => l >= 6) && !/\d/u.test(t) && !L.effect_words.some((w) => t.includes(w)) && !(r.name && (r.name.match(/[가-힣]{2,}/gu) || []).some((w) => t.includes(w.slice(0, 2))))) {
      const ws = r._sents.map((s) => new Set(contentWords(s)));
      let shared = false;
      for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) if ([...ws[i]].some((w) => ws[j].has(w))) shared = true;
      if (!shared) enqueue('S05', r, { sentences: r._sents.length });
    }

    // S06 농담 해설
    if (gate('S06')) {
      for (const s of r._sents) {
        const m = s.match(rx(L.joke_explain_regex));
        // '좋'은 '좋아하는'·'좋은데' 같은 다른 뜻과 갈리므로 '좋다/좋지' 로 끝날 때만 본다
        if (m && /좋$/u.test(m[0]) && !/^[다지]/u.test(s.slice(s.indexOf(m[0]) + m[0].length))) continue;
        if (m && !/\d|(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*번째/u.test(s)) { push('S06', gate('S06'), r, { match: m[0] }, s); break; }
      }
    }

    // S07 이름 반복 설명 (manual 큐)
    if (gate('S07') && r.name && r._g.has('flavor') && !/\d/u.test(t) && r._sents.length <= 2) {
      const toks = contentWords(r.name).filter((w) => len(w) >= 3);
      const hit = toks.find((w) => t.includes(w));
      if (hit) enqueue('S07', r, { nameToken: hit });
    }

    // S08 과도한 의인화
    if (gate('S08')) {
      const strict = L.system_nouns.filter((n) => !/^(코인|유물)/u.test(n));
      let objCount = 0;
      let flagged = false;
      for (const s of r._sents) {
        const emo = L.emotion_verbs.map((w) => ({ w, i: s.indexOf(w) })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i)[0];
        if (!emo) continue;
        const before = s.slice(Math.max(0, emo.i - 14), emo.i);
        const noun = strict.find((n) => before.includes(n));
        if (noun && !/[.!?]/u.test(before.slice(before.indexOf(noun)))) {
          push('S08', g.has('dialogue') ? 'warn' : gate('S08'), r, { subject: noun, verb: emo.w }, s);
          flagged = true;
          break;
        }
        if (/(^|\s)(코인|유물)(들|은|이)/u.test(s)) objCount++;
      }
      if (!flagged && objCount >= 2) push('S08', 'warn', r, { objectSubjectSentences: objCount });
    }

    // S09 정형 3문장 구조
    if (gate('S09') && r._sents.length === 3) {
      const ls = r._lens;
      const a = ls[2] <= 14 && ls[2] < Math.min(ls[0], ls[1]);
      const w2 = contentWords(r._sents[1]);
      const w3 = contentWords(r._sents[2]);
      const rep = w3.filter((w) => w2.includes(w));
      const b = ls.every((l) => l <= 20) && rep.length >= 2;
      if (a || b) push('S09', gate('S09'), r, a ? { lastLen: ls[2], lens: ls } : { repeated: rep, lens: ls });
    }

    // S10 기계적 튜토리얼 · S26 화면 설명 중복 (정규식 사전)
    for (const [id, ref] of [['S10', 'mech_tutorial_regex'], ['S26', 'screen_explain_regex']]) {
      if (!gate(id)) continue;
      for (const s of r._sents) {
        const m = arr(L[ref]).map((p) => s.match(rx(p))).find(Boolean) || arr(L[ref]).map((p) => t.match(rx(p))).find(Boolean);
        if (m) { push(id, gate(id), r, { match: m[0] }, s); break; }
      }
    }

    // S11 선택 정당화(대사·따옴표 안 빈정거림은 warn)
    if (gate('S11')) {
      const w = L.choice_justify.find((x) => t.includes(x));
      if (w) push('S11', g.has('dialogue') || inQuote(r, t.indexOf(w)) ? 'warn' : gate('S11'), r, { match: w });
    }

    // S12 화자 어투 불일치
    if (gate('S12')) {
      const classes = r._psents.map(endingClass);
      const registers = new Set(classes.filter((c) => ['합쇼', '해요', '반말'].includes(c)));
      const isSys = g.has('system') || g.has('explain');
      if (isSys && (registers.has('합쇼') || registers.has('반말'))) {
        const bad = r._psents[classes.findIndex((c) => c === '합쇼' || c === '반말')];
        push('S12', gate('S12'), r, { register: [...registers].join('+'), rule: 'b' }, bad);
      } else if (!isSys && !g.has('dialogue') && registers.size >= 2) {
        push('S12', gate('S12'), r, { register: [...registers].join('+'), rule: 'a' });
      }
    }

    // S13 과도한 긍정 피드백
    if (gate('S13')) {
      const w = L.hype_banner_words.find((x) => t.includes(x));
      if (w) {
        const c = r.context;
        if (c === undefined) push('S13', 'warn', r, { match: w, note: 'context 없음 — 배너 조건 미검증' });
        else if (!((c.pBust ?? 0) >= rules.rules.find((x) => x.id === 'S13').detector.context.pBust_min || (c.mult ?? 0) >= 2 || c.kill || c.jackpot)) push('S13', gate('S13'), r, { match: w, context: c });
      }
    }

    // S14 이식성 (manual 큐): 이름 어절·효과 낱말·숫자·한글 수사가 하나도 없는 코인·유물·소모품·적·보스 플레이버
    if (gate('S14') && r.name && /^flavor:(coin|relic|item|enemy|boss|species|job)$/u.test(r.kind)) {
      const nameToks = (r.name.match(/[가-힣]{2,}/gu) || []).map((w) => w.slice(0, 2));
      const hasName = nameToks.some((w) => t.includes(w));
      const hasEff = L.effect_words.some((w) => t.includes(w));
      const hasNum = /\d/u.test(t) || KOR_NUM.test(t);
      if (!hasName && !hasEff && !hasNum) enqueue('S14', r, { nameTokens: nameToks });
    }

    // S15 세계관 키워드 항목당 상한
    if (gate('S15')) {
      const counts = worldCounts(t, r.name);
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      if (total > rules.rules.find((x) => x.id === 'S15').detector.thresholds.per_item_max) push('S15', gate('S15'), r, { counts, total });
    }

    // S22 시스템 문구 은유
    if (gate('S22')) {
      let s2 = stripNames(t, ctx, r.name);
      // 선택지 라벨은 행동 설명('노래 대결을 제안한다')이 이벤트 내용이다 → 효과 요약 괄호 안만 본다
      if (r.kind === 'event:choice') s2 = (s2.match(/\([^)]*\)/gu) || []).join(' ');
      for (const w of L.metaphor_in_system) {
        const m = s2.match(rx(METAPHOR_OVERRIDE[w] || w));
        if (m) { push('S22', gate('S22'), r, { match: m[0] }); break; }
      }
    }

    // S23 규칙 문구 숫자·조건 누락
    // S23 의 applies 는 system 이지만 detector 는 선택지 라벨(event:choice)도 대상으로 적는다 → 종류로 직접 건다
    if (want('S23') && ['system:relic', 'system:item', 'system:face', 'event:choice'].includes(r.kind)) {
      const hasNum = /[0-9]|절반|[두세네] 배/u.test(t) || /(^|\s)(하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열)(\s|$|[ 번개장배])/u.test(t);
      if (!hasNum && !EFFECT_WHITELIST.test(t)) push('S23', ruleById.S23.severity, r, { missing: '숫자' });
      else if (r.kind === 'system:relic' && /다[.]?(\s|$)/u.test(t) && !/(때|마다|면(?![가-힣])|(?<![가-힣])시(?![가-힣])|동안|턴|전투|정산|시작|끝|이상|이하|까지|부터)/u.test(t)) push('S23', 'warn', r, { missing: '시점·조건' });
    }

    // S24 문장 길이 상한
    if (gate('S24')) {
      const th = ruleById.S24.detector.thresholds;
      const isSys = g.has('system') || g.has('explain');
      const over = r._sents.map((s, i) => [s, r._lens[i]]).filter(([, l]) => l > (isSys ? th.system_max : th.prose_max));
      if (over.length) {
        const sev = isSys ? 'error' : over.length > th.prose_over_per_item_max ? 'error' : 'warn';
        if (r._g.has('system') || r._g.has('explain') || r._g.has('flavor') || r._g.has('event') || r._g.has('dialogue')) push('S24', sev, r, { over: over.map(([, l]) => l), max: isSys ? th.system_max : th.prose_max }, over[0][0]);
      }
      if (r.kind === 'system:mechanic' && r._sents.length > 2) push('S24', 'error', r, { sentences: r._sents.length, max: 2 });
    }

    // S25 용어 일관(폐기어·개발 용어)
    if (gate('S25')) {
      const s2 = stripNames(t, ctx, r.name);
      const m = s2.match(rx(L.deprecated_v2_regex)) || s2.match(rx(L.dev_terms_regex));
      if (m) push('S25', gate('S25'), r, { match: m[0] });
    }

    // S27 격려·칭찬
    if (gate('S27')) {
      const w = L.praise.find((x) => t.includes(x));
      if (w) push('S27', gate('S27'), r, { match: w });
    }

    // S28 감탄 부호 남용
    if (gate('S28')) {
      const n = (t.replace(/\$\{[^}]*\}/gu, '').match(/!/gu) || []).length;
      if (n) {
        const isSys = g.has('system') || g.has('explain');
        const banner = /^[가-힣 ]{1,6}!$/u.test(t.trim()) && !/(요|다)!$/u.test(t.trim());
        if (isSys ? !banner || n > 1 : n > (g.has('dialogue') ? 2 : 1)) push('S28', gate('S28'), r, { exclamations: n });
      }
    }

    // S29 '것 같은'·'마치 ~처럼'
    if (gate('S29')) {
      const ms = t.match(rx(L.seems_like_regex, 'gu')) || [];
      if (ms.length) push('S29', ms.length >= 2 ? 'error' : gate('S29'), r, { matches: ms });
    }

    // S30 대조 접속·3단 나열
    if (gate('S30')) {
      const m1 = t.match(rx(L.contrast_connective_regex));
      const m2 = t.match(rx(L.triple_list_regex));
      if (m1) push('S30', gate('S30'), r, { match: m1[0], kind: 'contrast' });
      else if (m2) push('S30', gate('S30'), r, { match: m2[0], kind: 'triple' });
    }

    // S31 의미 없는 형용사
    if (gate('S31')) {
      const s2 = r.name ? t.split(r.name).join(' ') : t;
      const w = L.empty_adjectives.find((x) => s2.includes(x));
      if (w) push('S31', gate('S31'), r, { match: w });
    }

    // S32 존재 선언
    if (gate('S32')) {
      const m = t.match(rx(L.exist_declare_regex));
      if (m) push('S32', gate('S32'), r, { match: m[0] });
    }

    // S33 부정 정의 반복
    if (gate('S33')) {
      const exempt = (r.src === 'data/v2/species.json' && r.id === 'SP_glim' && r.key === 'lines[0]') || (r.src === 'data/flavor.json' && r.key === 'ending.victory.lines[4]');
      const m = t.match(rx(L.negation_define_regex));
      if (m && !exempt) push('S33', gate('S33'), r, { match: m[0] });
    }

    // ---- TXT3(2차 리뷰) 추가 규칙 S34~S38 ----
    // S34 단어 나열 분위기: 동사 없는 짧은 명사 단편 문장이 3개 이상 연속('룰렛. 환호. 한숨.'). 같은 낱말 반복(의성어)은 제외
    if (gate('S34')) {
      // 단편 = 동사 없는 명사 종결, ≤3어절·≤12자, 숫자·물음표·느낌표·지시어 없음
      const frag = (s) => {
        if (/[?!]/u.test(s)) return null;
        const core = s.replace(/[\s.…”’』」“‘『「"']+$/u, '').replace(/^[“‘『「"'\s]+/u, '').trim();
        return core && len(core) <= 12 && core.split(/\s+/u).length <= 3 && !/\d/u.test(core) && !rx(L.anaphora_regex).test(core) && endingClass(core) === '명사' ? core : null;
      };
      let run = [];
      let hit = null;
      for (const s of r._sents) {
        const f = frag(s);
        if (!f) { run = []; continue; }
        run.push(f);
        // 서로 다른 단편 3개부터. 같은 낱말 반복·첫 글자가 같은 의성어 변주('치직. 치지직. 치지지직.')는 제외
        const distinct = new Set(run);
        const onomatopoeia = run.every((x) => !x.includes(' ')) && new Set(run.map((x) => x[0])).size === 1;
        if (run.length >= 3 && distinct.size >= 3 && !onomatopoeia) { hit = [...run]; break; }
      }
      if (hit) push('S34', gate('S34'), r, { fragments: hit });
    }

    // S35 이미지 프롬프트형 묘사: 한 문장에 색채어 + 질감·광학 수식어, 숫자 없음
    if (gate('S35')) {
      const own = r.name ? t.split(r.name).join(' ') : t;
      const colorRe = rx(L.prompt_visual_regex.color, 'gu');
      const texRe = rx(L.prompt_visual_regex.texture, 'gu');
      for (const s of sentences(own)) {
        if (/\d/u.test(s)) continue;
        const c = s.match(colorRe) || [];
        const x = s.match(texRe) || [];
        if (c.length && x.length) { push('S35', gate('S35'), r, { color: c, texture: x }, s); break; }
      }
    }

    // S36 그래픽 중복 외형 서술: 그림이 있는 대상의 플레이버·이벤트 본문에서 '~처럼 생긴' 류
    if (gate('S36') && /^(flavor:(coin|relic|item|enemy|boss|species)|event:body)$/u.test(r.kind)) {
      const m = stripNames(t, ctx, r.name).match(rx(L.appearance_dup_regex));
      if (m) push('S36', gate('S36'), r, { match: m[0] });
    }

    // S37 연결 없는 마지막 문장: 앞 문장과 내용어·지시어로 이어지지 않는 짧은 끝문장.
    //  warn = 새 근거(인과 연결) + 불특정 행위자('아무도 안 묻는다')로 기괴한 마무리를 만드는 경우. 그 밖에 3문장 이상에서 새 주어가 나오면 리뷰 큐.
    if (gate('S37') && r._sents.length >= 2) {
      const last = r._sents[r._sents.length - 1];
      const lastLen = r._lens[r._lens.length - 1];
      if (lastLen <= 18 && !/\d/u.test(last) && !rx(L.anaphora_regex).test(last)) {
        const prev = new Set(r._sents.slice(0, -1).flatMap((s) => contentWords(s).map((w) => w.slice(0, 2))));
        const shared = contentWords(last).some((w) => prev.has(w.slice(0, 2)));
        if (!shared) {
          const m = last.match(rx(L.causal_tail_regex));
          const generic = /(아무도|누구도|다들|사람들|모두|아무나)/u.test(last);
          if (m && generic) push('S37', gate('S37'), r, { causal: m[0].trim(), generic: true, last }, last);
          else if (r._sents.length >= 3 && lastLen <= 14 && /[가-힣]+(이|가|은|는)\s/u.test(last)) enqueue('S37', r, { last });
        }
      }
    }

    // S38 반복 행동 분위기 문구: 휴식·보상 결과 화면 키의 해설자 문구
    if (gate('S38') && r.kind === 'flavor:screen' && r.key && L.action_result_keys.some((k) => r.key === k || r.key.startsWith(`${k}[`))) {
      push('S38', gate('S38'), r, { key: r.key });
    }

    // S42 주기 변화로 끝내는 추상 마무리(FX68): 2문장 이상, 마지막 문장 ≤20자·숫자 없음·'막마다 바뀐다' 류
    if (gate('S42') && r._sents.length >= 2) {
      const last = r._sents[r._sents.length - 1];
      const m = last.match(rx(L.cycle_tail_regex));
      if (r._lens[r._lens.length - 1] <= 20 && !/\d/u.test(last) && m) push('S42', gate('S42'), r, { match: m[0], last }, last);
    }

    // ---- TERM1 용어집 규칙 S39(금지 별칭·약어)·S40(조사 없는 장소 명사 묶음)·S41(게임 뜻의 '판') ----
    // 패턴·범위(scope)는 data/v2/glossary.json 의 forbidden(loadRules 가 lexicons.glossary 로 합친다). 항목 이름은 S22·S25 처럼 지우고 본다.
    //  scope all = 모든 문구에 규칙 심각도 · system = 시스템·해설·선택지 error, 산문(플레이버·이벤트·대사) warn · system-only = 시스템 문구만
    {
      const G = L.glossary || {};
      const isSys = g.has('system') || g.has('explain') || g.has('choice');
      const isProse = g.has('flavor') || g.has('event') || g.has('dialogue');
      if (isSys || isProse) {
        const s2 = stripNames(t, ctx, r.name);
        for (const id of ['S39', 'S40', 'S41']) {
          if (!want(id) || !ruleById[id] || !(G[id] || []).length) continue;
          for (const p of G[id]) {
            const sev = p.scope === 'all' || isSys ? ruleById[id].severity : p.scope === 'system' ? 'warn' : null;
            if (!sev) continue;
            const m = s2.match(rx(p.pattern));
            if (m) { push(id, sev, r, { term: p.term, match: m[0], use: p.use }); break; }
          }
        }
      }
    }
  }

  // ---- 화면(이벤트) 단위: S16 ----
  if (want('S16')) {
    const evs = new Map();
    for (const r of rows) if (r._g.has('event') && r.id) { const k = `${r.src}|${r.id}`; if (!evs.has(k)) evs.set(k, []); evs.get(k).push(r); }
    for (const rs of evs.values()) {
      const kinds = {};
      for (const r of rs) for (const w of Object.keys(worldCounts(r.text, r.name))) kinds[w] = (kinds[w] || 0) + 1;
      if (Object.keys(kinds).length >= 2) push('S16', ruleById.S16.severity, rs[0], { kinds });
    }
  }

  // ---- 순서 단위(S18~S21): 이벤트 본문은 이벤트 1건으로 합친다 ----
  const units = [];
  const bodyUnits = new Map();
  for (const r of rows) {
    if (r.kind === 'event:body') {
      const k = `${r.src}|${r.id}`;
      let u = bodyUnits.get(k);
      if (!u) { u = { row: r, lines: [], kind: 'event:body', group: `${r.src}|event:body` }; bodyUnits.set(k, u); units.push(u); }
      u.lines.push(r.text);
    } else if ((r._g.has('flavor') || r._g.has('event') || r._g.has('dialogue')) && r.kind !== 'flavor:act') {
      const key = r.kind.startsWith('event:') ? r.kind : r.key.replace(/\[\d+\]/gu, '').replace(/^choices\.\d+\./u, '');
      units.push({ row: r, lines: [r.text], kind: r.kind, group: `${r.src}|${r.kind}|${r.kind.startsWith('event:') ? '' : key}` });
    }
  }
  for (const u of units) {
    u.text = u.lines.join(' ');
    u.sents = sentences(u.text);
    u.lens = u.sents.map(len);
    u.last = u.sents[u.sents.length - 1];
    u.first = u.sents[0];
    u.g = u.kind === 'event:body' ? new Set(['event']) : u.row._g;
  }
  const byGroup = new Map();
  for (const u of units) { if (!byGroup.has(u.group)) byGroup.set(u.group, []); byGroup.get(u.group).push(u); }
  const bucket = (l) => (l <= 10 ? '단' : l <= 24 ? '중' : '장');
  const runs = (list, shapeOf, id, appliesGroup, label) => {
    if (!want(id)) return;
    const rule = ruleById[id];
    const max = rule.detector.thresholds.run_max;
    let cur = 0;
    let prev;
    for (const u of list) {
      if (!rule.applies.some((a) => u.g.has(a))) { cur = 0; prev = undefined; continue; }
      const sh = JSON.stringify(shapeOf(u));
      if (sh === prev) cur++; else cur = 1;
      prev = sh;
      if (cur > max) push(id, rule.severity, u.row, { [label]: JSON.parse(sh), run: cur });
    }
  };
  const opener = (u) => {
    const f = u.lines[0].trim();
    if (/^[“「"]/u.test(f)) return '대사';
    if (/^(표지판|쪽지|팻말|안내문|메모|『)/u.test(f)) return '표지판';
    if (/^규칙/u.test(f)) return '규칙';
    if (/(너는|네가|네 손|당신)/u.test(u.first) && /(다|요)[.]?$/u.test(u.first) && /(너는|네가|네 손|당신)/u.test(u.first.slice(0, 8))) return '행동';
    return '묘사';
  };
  for (const list of byGroup.values()) {
    runs(list, (u) => [endingClass(u.last), u.lens[u.lens.length - 1] <= 14, /[”』」]$/u.test(u.last)], 'S18', null, 'shape');
    runs(list, (u) => [u.sents.length, u.lens.map(bucket)], 'S19', null, 'pattern');
    runs(list, (u) => [u.first.split(/\s+/u)[0]], 'S20', null, 'firstWord');
    if (want('S20')) {
      // 명사 단편으로 시작하는 항목이 3개 연속이면 warn(같은 꼴)
      const rule = ruleById.S20;
      let cur = 0;
      for (const u of list) {
        if (!rule.applies.some((a) => u.g.has(a))) { cur = 0; continue; }
        const frag = endingClass(u.first) === '명사' && /[.]$/u.test(u.first.trim()) && len(u.first) <= 14;
        cur = frag ? cur + 1 : 0;
        if (cur > rule.detector.thresholds.run_max) push('S20', rule.severity, u.row, { fragmentOpenerRun: cur });
      }
      // 한 분류에서 같은 첫 어절이 40% 이상(10개 이상일 때)
      const applicable = list.filter((u) => rule.applies.some((a) => u.g.has(a)));
      if (applicable.length >= 10) {
        const cnt = {};
        for (const u of applicable) { const w = u.first.split(/\s+/u)[0]; cnt[w] = (cnt[w] || 0) + 1; }
        const [w, c] = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
        if (c / applicable.length >= rule.detector.thresholds.share_max) push('S20', rule.severity, applicable[0].row, { firstWord: w, share: +(c / applicable.length).toFixed(3) });
      }
    }
  }
  // S21: 이벤트 서술 구조(서명 3연속 + 묘사 시작 비율)
  if (want('S21')) {
    const rule = ruleById.S21;
    for (const [grp, list] of byGroup) {
      if (!grp.endsWith('|event:body')) continue;
      let cur = 0;
      let prev;
      for (const u of list) {
        const sig = JSON.stringify([opener(u), u.lens[u.lens.length - 1] <= 14]);
        cur = sig === prev ? cur + 1 : 1;
        prev = sig;
        if (cur > rule.detector.thresholds.run_max) push('S21', rule.severity, u.row, { signature: JSON.parse(sig), run: cur });
      }
      const desc = list.filter((u) => opener(u) === '묘사').length;
      stats.event_desc_opener_ratio = +(desc / Math.max(1, list.length)).toFixed(3);
      if (list.length >= 10 && desc / list.length > rule.detector.thresholds.desc_opener_share_max) {
        violations.push({ rule: 'S21', severity: rule.severity, kind: 'event:body', src: grp.split('|')[0], key: '(corpus)', id: null, name: null, line: null, scope: 'v2', text: `이벤트 ${list.length}종 중 ${desc}종이 묘사로 시작(${stats.event_desc_opener_ratio})`, evidence: { share: stats.event_desc_opener_ratio, max: rule.detector.thresholds.desc_opener_share_max }, corpus: true });
      }
    }
  }

  // ---- 말뭉치 합계: S17 키워드 총량, S29·S30·S32·S33 합계 상한, 수치 통계 ----
  const prose = rows.filter((r) => r._g.has('prose') || r.kind.startsWith('flavor:') || r.kind.startsWith('dialogue:') || r.kind === 'event:body' || r.kind === 'event:result');
  const corpusViolation = (id, sev, text, evidence) => violations.push({ rule: id, severity: sev, kind: null, src: '(corpus)', key: null, id: null, name: null, line: null, scope: 'v2', text, evidence, corpus: true });
  if (want('S17') && rows.length > 50) {
    const tot = {};
    for (const r of prose) for (const [w, c] of Object.entries(worldCounts(r.text, null))) tot[w] = (tot[w] || 0) + c;
    const tgt = rules.targets.world_keyword_corpus_total;
    const sum = Object.values(tot).reduce((a, b) => a + b, 0);
    stats.world_keyword_total = sum;
    stats.world_keyword_by_word = tot;
    if (sum > tgt.target_max) corpusViolation('S17', 'info', `세계관 키워드 총 ${sum}회(목표 ≤${tgt.target_max})`, { total: sum, max: tgt.target_max });
    for (const [w, c] of Object.entries(tot)) { const mx = tgt.per_word_max[w]; if (mx !== undefined && c > mx) corpusViolation('S17', 'info', `'${w}' ${c}회(상한 ${mx})`, { word: w, count: c, max: mx }); }
  }
  if (rows.length > 50) {
    const count = (id) => violations.filter((v) => v.rule === id && !v.corpus).length;
    const caps = [['S29', 'corpus_max'], ['S32', 'corpus_max'], ['S33', 'corpus_max']];
    for (const [id, k] of caps) {
      const cap = ruleById[id].detector.thresholds[k];
      if (want(id) && count(id) > cap) corpusViolation(id, ruleById[id].severity, `${ruleById[id].name} 합계 ${count(id)}건(상한 ${cap})`, { total: count(id), max: cap });
    }
    if (want('S30')) {
      const tri = violations.filter((v) => v.rule === 'S30' && v.evidence.kind === 'triple').length;
      const cap = ruleById.S30.detector.thresholds.triple_list_corpus_max;
      if (tri > cap) corpusViolation('S30', 'warn', `3단 나열 합계 ${tri}건(상한 ${cap})`, { total: tri, max: cap });
    }
  }
  // SLOP3(검수관) 규칙 S43~S53 — tools/lib/slop3_rules.mjs
  lintSlop3({ rows, rules, ruleById, want, sevFor, push, enqueue, corpusViolation });
  // 수치 통계(요약용)
  const fl = rows.filter((r) => r.kind.startsWith('flavor:') && r.scope === 'v2');
  const multi = fl.filter((r) => r._sents.length >= 2);
  stats.flavor_rows = fl.length;
  stats.flavor_sentences = fl.reduce((a, r) => a + r._sents.length, 0);
  stats.three_sentence_share = +(fl.filter((r) => r._sents.length === 3).length / Math.max(1, fl.length)).toFixed(3);
  stats.three_sentence_punch_share = +(fl.filter((r) => r._sents.length === 3 && r._lens[2] <= 14 && r._lens[2] < Math.min(r._lens[0], r._lens[1])).length / Math.max(1, fl.length)).toFixed(3);
  stats.punch_last_short_share = +(multi.filter((r) => r._lens[r._lens.length - 1] <= 14).length / Math.max(1, multi.length)).toFixed(3);
  stats.system_sentences_over40 = rows.filter((r) => r._g.has('system') || r._g.has('explain')).reduce((a, r) => a + r._lens.filter((l) => l > 40).length, 0);
  const flSent = fl.reduce((a, r) => a + r._lens.length, 0);
  stats.flavor_sentences_over35_ratio = +(fl.reduce((a, r) => a + r._lens.filter((l) => l > 35).length, 0) / Math.max(1, flSent)).toFixed(3);
  stats.exclamation_strings = rows.filter((r) => r.text.includes('!')).length;
  stats.seems_like_total = prose.reduce((a, r) => a + (r.text.match(rx(L.seems_like_regex, 'gu')) || []).length, 0);
  return { violations, queue, stats };
}
