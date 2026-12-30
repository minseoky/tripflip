// SLOP3: 슬롭 검수관(SLOP2)이 제안한 규칙 S43~S53 의 탐지 구현. 설명·근거는 docs/SLOP_RULES.md §10, 어휘는 data/slop_rules.json lexicons.
// slop_engine.mjs 의 lintRows 가 마지막에 부른다. rows 는 엔진이 사전 계산한 필드(_g·_sents·_lens)를 가진 행이다.
const rxCache = new Map();
const rx = (src, flags = 'u') => {
  const k = `${flags}/${src}`;
  let r = rxCache.get(k);
  if (!r) { r = new RegExp(src, flags); rxCache.set(k, r); }
  return r;
};
const len = (s) => [...s].length;
const NUM_WORD = '하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열|스무|서른|마흔|쉰|예순|백|천|한|두|세|네|석|넉';
const hasNumber = (s) => /[0-9]/u.test(s) || new RegExp(`(${NUM_WORD})\\s?(개|장|알|번|명|칸|마리|배|주|달|해|살|겹|권|잔|줄|알째|번째|성부)`, 'u').test(s);
const isProse = (r) => r._g.has('prose') || r.kind.startsWith('flavor:') || r.kind.startsWith('dialogue:') || r.kind === 'event:body' || r.kind === 'event:result';

export function lintSlop3({ rows, rules, ruleById, want, sevFor, push, enqueue, corpusViolation }) {
  const L = rules.lexicons;
  const quotedRe = rx(rules.quoted_span, 'gu');
  const stripQuotes = (s) => s.replace(quotedRe, ' ');
  const lastOf = (r) => r._sents[r._sents.length - 1];
  const plainLast = (r) => lastOf(r).replace(/[\s.!?…”’』」)]+$/u, '');
  const gate = (id, r) => (want(id) && ruleById[id] ? sevFor(ruleById[id], r._g) : null);
  const abstractRe = new RegExp(`(?<![가-힣])(${L.abstract_nouns.join('|')})(이|가|은|는|도|을|를|이다|이라|이지|이야|만|의)?(?![가-힣])`, 'u');

  const undercutHits = [];
  const authorityHits = [];
  for (const r of rows) {
    const body = stripQuotes(r.text);
    const last = lastOf(r);
    const lastLen = r._lens[r._lens.length - 1];

    // S43 2문장 추상 마무리: 평서 + 숫자·사물 없는 추상 명사/명언형/지시어 끝문장
    if (gate('S43', r) && r._sents.length >= 2 && lastLen <= 22 && !hasNumber(last) && /다[.]?$/u.test(plainLast(r)) && !/[“"]/u.test(last)
      && !rx(L.effect_words_regex).test(last) && !new RegExp(`(${NUM_WORD})\\s?뿐이다`, 'u').test(last)) {
      const abs = abstractRe.exec(stripQuotes(last));
      const aph = rx(L.aphorism_tail_regex).exec(last);
      const anaphoric = lastLen <= 14 && rx(L.anaphora_tail_regex).test(last);
      if (abs || aph || anaphoric) push('S43', gate('S43', r), r, { last, ...(abs ? { abstract: abs[1] } : {}), ...(aph ? { aphorism: aph[0].trim() } : {}), ...(anaphoric ? { anaphoric: true } : {}) }, last);
    }

    // S44 명언형 종결·일반 주어 선언(상점 딜러 말투는 제외)
    // 제외: 규칙 정보('확률은 그대로다')·수사+뿐이다·화자/청자를 가리키는 구체 대사('돈은 내가 줘')
    if (gate('S44', r) && r.kind !== 'dialogue:shop' && !hasNumber(last) && !rx(L.effect_words_regex).test(last)
      && !new RegExp(`(${NUM_WORD})\\s?뿐이다`, 'u').test(last)) {
      const ap = rx(L.aphorism_tail_regex).exec(plainLast(r));
      const gs = rx(L.person_pronoun_regex).test(last) ? null : rx(L.generic_subject_regex).exec(last.trim());
      if (ap || gs) push('S44', gate('S44', r), r, { last, ...(ap ? { aphorism: ap[0].trim() } : {}), ...(gs ? { subject: gs[1] } : {}) }, last);
    }

    // S45 취소 한 줄: 캐릭터(id)당 첫 한 번은 말버릇으로 허용, 코퍼스 합계 > 3 이면 corpus warn
    if (gate('S45', r) && r._sents.length >= 2 && lastLen <= 14 && rx(L.undercut_regex).test(last)) undercutHits.push(r);

    // S48 모호한 권위
    if (gate('S48', r) && !r.text.includes('출처는')) {
      const m = rx(L.authority_regex).exec(body);
      if (m) { authorityHits.push(r); push('S48', gate('S48', r), r, { match: m[0] }); }
    }

    // S49 감정·상태 칵테일(0건이 정상 — 새 문구 게이트)
    if (gate('S49', r)) {
      const m = rx(L.cocktail_regex).exec(body);
      if (m) push('S49', gate('S49', r), r, { match: m[0] });
    }

    // S50 가짜 정밀 숫자(리뷰 큐)
    if (want('S50') && ruleById.S50 && sevFor(ruleById.S50, r._g) && hasNumber(body) && !rx(L.number_context_regex).test(body)) {
      enqueue('S50', r, { number: (body.match(/[0-9]+|(하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열|스무|백|천)\s?[가-힣]?/u) || [''])[0] });
    }

    // S51 번역투·AI 문체 표지(서술문만 — 캐릭터 대사는 패러디라 제외)
    if (gate('S51', r) && !r.kind.startsWith('dialogue:')) {
      const hits = Object.entries(L.ko_ai_regex).filter(([, p]) => rx(p).test(body)).map(([name]) => name);
      if (/…/u.test(body) && !/[“"(]/u.test(r.text)) hits.push('이유 없는 …');
      if (hits.length) push('S51', gate('S51', r), r, { tells: hits });
    }

    // S52 문장 길이 균일(보고만): 3문장 이상·변동계수 < 0.2, 전부 ≤4자인 의성어 반복은 제외
    if (gate('S52', r) && r._sents.length >= 3 && !r._lens.every((l) => l <= 4)) {
      const mean = r._lens.reduce((a, b) => a + b, 0) / r._lens.length;
      const sd = Math.sqrt(r._lens.reduce((a, b) => a + (b - mean) ** 2, 0) / r._lens.length);
      if (mean && sd / mean < 0.2) push('S52', gate('S52', r), r, { lens: r._lens, cv: +(sd / mean).toFixed(2) });
    }
  }

  // S45 합계
  if (want('S45') && ruleById.S45) {
    const seen = new Set();
    for (const r of undercutHits) {
      const who = r.kind.startsWith('dialogue:') ? `${r.src}|${r.id ?? r.kind}` : null;
      if (who && !seen.has(who)) { seen.add(who); continue; }
      push('S45', sevFor(ruleById.S45, r._g), r, { last: lastOf(r) }, lastOf(r));
    }
    const cap = ruleById.S45.detector.thresholds.corpus_max;
    if (rows.length > 50 && undercutHits.length > cap) corpusViolation('S45', 'warn', `취소 한 줄 합계 ${undercutHits.length}건(상한 ${cap})`, { total: undercutHits.length, max: cap });
  }
  if (want('S48') && ruleById.S48 && rows.length > 50) {
    const cap = ruleById.S48.detector.thresholds.corpus_max;
    if (authorityHits.length > cap) corpusViolation('S48', 'info', `모호한 권위 합계 ${authorityHits.length}건(상한 ${cap})`, { total: authorityHits.length, max: cap });
  }

  // S46 같은 이미지 반복 상한: 이미지마다 서로 다른 문구 수가 max 를 넘으면 초과분부터 warn
  if (want('S46') && ruleById.S46) {
    for (const img of L.image_lexicon) {
      const re = rx(img.re);
      let n = 0;
      for (const r of rows) {
        if (!sevFor(ruleById.S46, r._g) || !isProse(r) || !re.test(r.text)) continue;
        n++;
        if (n > img.max) push('S46', sevFor(ruleById.S46, r._g), r, { image: img.id, count: n, max: img.max });
      }
    }
  }

  // S47 캐스트 공용 말버릇: 한 항목 안에서 되풀이되는 2어절 이상 구가 다른 종족의 항목에도 되풀이된다
  if (want('S47') && ruleById.S47) {
    const phraseOwners = new Map();
    const cands = [];
    for (const r of rows) {
      if (!/^SP_/u.test(r.id || '') || !/^(dialogue:species|flavor:species|flavor:lore)$/u.test(r.kind)) continue;
      const words = r.text.replace(/[.!?…,“”‘’()]/gu, ' ').split(/\s+/u).filter(Boolean);
      const rep = new Set();
      for (const n of [3, 2]) {
        const seen = new Map();
        for (let i = 0; i + n <= words.length; i++) {
          const g = words.slice(i, i + n).join(' ');
          if (!seen.has(g)) seen.set(g, []);
          seen.get(g).push(i);
        }
        for (const [g, pos] of seen) {
          if (pos.length >= 2 && pos[pos.length - 1] - pos[0] >= n && ![...rep].some((p) => p.includes(g))) rep.add(g);
        }
      }
      for (const g of rep) {
        if (!phraseOwners.has(g)) phraseOwners.set(g, new Set());
        phraseOwners.get(g).add(r.id);
        cands.push([r, g]);
      }
    }
    for (const [r, g] of cands) {
      const owners = phraseOwners.get(g);
      if (owners.size > 1) push('S47', sevFor(ruleById.S47, r._g) || ruleById.S47.severity, r, { phrase: g, species: [...owners] });
    }
  }

  // S53 이벤트 '떠나기' 결과 템플릿: 마지막 선택지 결과가 NPC 의 '다음에/또 봐' 로 끝나는 꼴, 상한 2
  if (want('S53') && ruleById.S53) {
    const maxIdx = new Map();
    for (const r of rows) {
      if (r.kind !== 'event:result') continue;
      const m = /choices\[(\d+)\]/u.exec(r.key || '');
      if (m) maxIdx.set(`${r.src}|${r.id}`, Math.max(maxIdx.get(`${r.src}|${r.id}`) ?? 0, Number(m[1])));
    }
    const cap = ruleById.S53.detector.thresholds.max;
    let n = 0;
    for (const r of rows) {
      if (r.kind !== 'event:result' || !rx(L.see_you_regex).test(r.text)) continue;
      const m = /choices\[(\d+)\]/u.exec(r.key || '');
      if (m && Number(m[1]) !== maxIdx.get(`${r.src}|${r.id}`)) continue;
      n++;
      if (n > cap) push('S53', sevFor(ruleById.S53, r._g), r, { count: n, max: cap });
    }
  }
}
