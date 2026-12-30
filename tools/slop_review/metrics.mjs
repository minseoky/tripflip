#!/usr/bin/env node
// SLOP2 자동 1차 지표(기존 린트 S01~S42 밖의 신호). 읽기 전용.
//   node tools/slop_review/metrics.mjs [--in out/slop2/corpus_rows.json] [--lint out/slop2/lint_base.json]
//        [--out out/slop2/metrics.json] [--ngram out/slop2/ngram_top.json]
// 지표 코드(M-*): 설명은 docs/SLOP_REVIEWER.md §3.1
//   M-A 자기복제 말버릇(코퍼스 n-gram 과대표집)  M-B 2문장 패턴(평서 + 추상 마무리 한 줄)  M-C 문장 길이 균일(분산 낮음)
//   M-D 동어반복(A도 A다 / N은 N이다)  M-E 감정·상태 칵테일  M-F 가짜 정밀 숫자  M-G 명언형 종결  M-H 3 나열
//   M-I 번역투·AI 문체 표지(한국어)  M-J 취소 한 줄(undercut)  M-K 모호한 권위(~라고 한다/소문)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, makeSplitter } from '../lib/corpus.mjs';
import { loadRules } from '../slop_lint.mjs';

const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[i + 1];
const IN = path.join(ROOT, opt.in || 'out/slop2/corpus_rows.json');
const LINT = path.join(ROOT, opt.lint || 'out/slop2/lint_base.json');
const OUT = path.join(ROOT, opt.out || 'out/slop2/metrics.json');
const NGRAM = path.join(ROOT, opt.ngram || 'out/slop2/ngram_top.json');

const rules = loadRules();
const { sentences } = makeSplitter(rules);
const len = (s) => [...s].length;
const JOSA = /(은|는|이|가|을|를|의|에서|에게|에|로|으로|과|와|도|만|까지|부터|처럼|보다|마다|조차|마저|라고|이라고|라|이)$/u;
const PUNCT = /[.!?…”’』」“‘『「"'(),·:;—\-]/gu;
const stem = (w) => {
  let t = w.replace(PUNCT, '');
  if (len(t) > 2) t = t.replace(JOSA, '');
  return t;
};
const words = (s) => s.replace(PUNCT, ' ').split(/\s+/u).filter(Boolean);
const hasDigit = (s) => /[0-9]/u.test(s) || /(하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열|스무|서른|마흔|쉰|예순|백|천|한|두|세|네|석|넉)\s?(개|장|알|번|명|칸|마리|배|주|달|해|살|겹|권|잔|줄|알째|번째|성부)/u.test(s);
const stripQuotes = (s) => s.replace(new RegExp(rules.quoted_span, 'gu'), ' ');

const ABSTRACT = ['가능성', '운명', '의미', '기억', '시간', '태도', '희망', '진실', '자유', '영혼', '존재', '본질', '교훈', '청춘', '인생', '운', '확률', '기록', '규칙', '규정', '장사', '가르침', '점괘', '통계', '설득', '세금', '습관', '선택', '욕심', '집착', '마음', '세상', '삶'];
const ABSTRACT_RE = new RegExp(`(?<![가-힣])(${ABSTRACT.join('|')})(이|가|은|는|도|을|를|이다|이라|이지|이야|만|의)?(?![가-힣])`, 'u');
const APHORISM_TAIL = /(법이다|법이지|것이다|거다|뿐이다|뿐이야|뿐이지|편이다|몫이다|마련이다|이란 그런|원래 |(은|는) 늘 |언제나|항상 |결국 |어차피 |그런 거(야|다)|거든요?$)/u;
const GENERIC_SUBJ = /^(운|인생|코인|확률|삶|세상|사람|시간|기억|선택|욕심|도박|행운|불운|규칙|돈)(은|는) /u;
const UNDERCUT = /(^|\s)(아니,|아니\.|대신|그래도|하지만|물론|적어도|아마도|아마|사실은|사실|다만|어쩌면)|(…|\.)\s*[가-힣 ]{0,8}만\.$|^(네|내|그|이) (쪽|몫|탓)만\.$/u;
const COCKTAIL = /[가-힣]+(와|과|이자|이면서|인 동시에) [가-힣]+(이|가) (뒤)?섞(인|여|이)|절반은 [가-힣]+,? 절반은|[가-힣]+이자 [가-힣]+(인|이다)|(반쯤|반은) [가-힣]+(이고|이자)/u;
const TRIPLE_SENT = (ss) => ss.length >= 3 && ss.slice(-3).every((s) => len(s) <= 10);
const TRIPLE_PAR = /([가-힣]+)(,|·|이든|도) [가-힣]+\2 [가-힣]+/u;
const TRIPLE_ONE = /(하나는|첫째는|한 명은|한쪽은)[^.]*(하나는|둘째는|다른 하나는|다른 쪽은)[^.]*(하나는|셋째는|나머지는|마지막은)/u;
const KO_AI = [
  ['할 수밖에', /할 수밖에/u], ['마치 ~처럼', /마치\s/u], ['~라는 점에서', /라는 점에서/u], ['~한 법이다', /[가-힣]+ 법이다/u],
  ['그리고 그것은', /그리고 그(것|건)은/u], ['피동 ~되어지다', /(되어진|되어지|되어졌|되어집)/u], ['~에 의해', /에 의해/u], ['~를 통해', /(을|를) 통해/u],
  ['~로 인해', /(으로|로) 인해/u], ['~것이다 종결', /것이다[.]?$/u], ['~수 있다 종결', /(ㄹ|을|할|될|볼|갈|올) 수 있다[.]?$/u], ['존재한다', /존재(한다|했다|하지)/u],
  ['~에 다름 아니다', /다름 아니/u], ['~하지 않을 수 없', /않을 수 없/u], ['의미심장', /의미심장|심오|묘한|기묘/u], ['증명/증거/상징', /(증명|증거|상징)(이다|한다|처럼)/u],
  ['여정·모험·경이', /(여정|모험|경이|찬란|신비)/u], ['~는 ~를 의미한다', /(을|를) (의미|뜻)한다/u],
];
const ELLIPSIS_ANON = (text, kind) => !kind.startsWith('dialogue') && /…/u.test(stripQuotes(text)) && !/[“"]/u.test(text) && !/\(/u.test(text);
const AUTHORITY = /(라고 한다|고 한다|소문이 있다|다고 들었|들은 적이 있다|다들 |사람들은 |누군가(는|가) 말)/u;

const rows = JSON.parse(fs.readFileSync(IN, 'utf8')).rows;
const lint = fs.existsSync(LINT) ? JSON.parse(fs.readFileSync(LINT, 'utf8')) : { violations: [], queue: [] };
const lintBy = new Map();
const keyOf = (v) => `${v.src}\u0001${v.key}\u0001${v.id ?? ''}`; // 코인·적은 key 가 'flavor'·'quote' 로 같아 id 까지 묶는다
for (const v of lint.violations || []) { const k = keyOf(v); if (!lintBy.has(k)) lintBy.set(k, { rules: new Set(), queue: new Set() }); lintBy.get(k).rules.add(`${v.rule}:${v.severity}`); }
for (const q of lint.queue || []) { const k = keyOf(q); if (!lintBy.has(k)) lintBy.set(k, { rules: new Set(), queue: new Set() }); lintBy.get(k).queue.add(q.rule); }

// ---- (a) n-gram 과대표집: 산문(tier1+2, system 제외) 어절 unigram/bigram·끝어미·첫어절 ----
const prose = rows.filter((r) => !r.system);
const uni = new Map(); const bi = new Map(); const tail = new Map(); const head = new Map(); const phrase = new Map();
const bump = (m, k, uid) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(uid); };
const STOP = new Set(['네', '내', '그', '이', '저', '한', '두', '세', '것', '거', '수', '때', '안', '못', '더', '좀', '다', '또', '잘', '왜', '뭐', '아', '어', '오', '응']);
for (const r of prose) {
  const ss = sentences(r.text);
  const ws = words(r.text).map(stem).filter((w) => len(w) >= 2 && !STOP.has(w));
  for (const w of ws) bump(uni, w, r.uid);
  for (let i = 0; i + 1 < ws.length; i++) bump(bi, `${ws[i]} ${ws[i + 1]}`, r.uid);
  const last = ss[ss.length - 1].replace(/[\s.!?…”’』」)]+$/u, '');
  const lw = last.split(/\s+/u).pop() || '';
  bump(tail, lw.slice(-3), r.uid);
  bump(head, words(ss[0])[0] || '', r.uid);
  // 관용구 후보: 고정 표현(자주 되풀이되는 짧은 구)
  for (const p of ['한 번 더', '아직', '벌써', '전부', '그대로', '다음에', '그게', '몰래', '한참', '천천히', '잠깐', '가끔', '늘 ', '처음이 아니', '적혀 있', '라고 한다', '본인', '본인은', '남은', '마지막', '이름', '장부', '영수증', '규정', '접수', '하우스', '네 몫', '네 것', '내 거', '그대로다', '그래도', '대신', '어차피', '원래', '조금', '제일', '둘 다', '하나만', '한 장', '그 자리', '이제', '다음 ']) if (r.text.includes(p)) bump(phrase, p.trim(), r.uid);
}
const top = (m, n, min = 3) => [...m.entries()].filter(([k, s]) => s.size >= min && k).sort((a, b) => b[1].size - a[1].size).slice(0, n).map(([k, s]) => ({ gram: k, items: s.size, uids: [...s].slice(0, 12) }));
const ngramTop = {
  generated: new Date().toISOString(), prose_items: prose.length,
  note: 'items = 그 n-gram 이 들어 있는 서로 다른 문구 수(산문 tier1+2, 시스템 안내 제외). 어절은 조사 제거 stem. Antislop 방식(과대표집)을 자체 코퍼스 안의 반복으로 번안 — 기준 코퍼스(사람 글)가 없으므로 "항목 수 대비 반복 비율"을 본다.',
  unigram: top(uni, 60), bigram: top(bi, 40, 2), sentence_tail: top(tail, 30), first_word: top(head, 30), phrase: top(phrase, 60, 2),
};
// 자기복제 말버릇: 서로 다른 항목 5개 이상에 나오는 bigram / 8개 이상 unigram(세계관 명사·효과어는 제외)
const WORLD = new Set(['하우스', '코인', '앞면', '뒷면', '장부', '영수증', '버섯', '모래', '유리', '네온', '룰렛', '칩', '딜러', '문어', '거울', '유물', '주머니', '카지노', '성당', '정예', '보스', '저주', '피해', '방어', '열기', '정산', '확률', '잭팟', '징크스', '축복', '불씨', '전투', '소원', '우물', '천막', '쪽지', '시계', '캔디', '그림자', '달', '별', '포자', '점액', '성가대', '주교', '수집가', '관광객', '상인', '수금원', '승려', '자판기', '기계', '제단', '봉투', '캡슐', '민달팽이', '수도승', '대장장이', '기사', '글림', '무그', '눌', '에코', '지지', '카라파스', '쌍둥이', '나방', '벌레', '해파리', '외계인', '토끼', '골렘', '여왕', '손님', '직원', '접수대', '번호', '규정', '보관']);
const tic = new Map();
for (const [k, s] of bi) if (s.size >= 4) tic.set(k, s);
for (const [k, s] of uni) if (s.size >= 9 && !WORLD.has(k)) tic.set(k, s);
for (const [k, s] of phrase) if (s.size >= 6 && !WORLD.has(k)) tic.set(k, s);

// ---- 행별 지표 ----
const out = [];
const stats = { kinds: {}, flags: {} };
const addStat = (code) => { stats.flags[code] = (stats.flags[code] || 0) + 1; };
for (const r of rows) {
  const ss = sentences(r.text);
  const lens = ss.map(len);
  const flags = [];
  const flag = (code, evidence) => { flags.push({ code, evidence }); addStat(code); };
  const body = stripQuotes(r.text);
  const last = ss[ss.length - 1];
  const lastPlain = last.replace(/[\s.!?…”’』」)]+$/u, '');
  const isDialogue = r.kind.startsWith('dialogue') || /^[“"]/u.test(r.text.trim());

  if (!r.system) {
    // M-A 자기복제 말버릇
    const ws = words(r.text).map(stem).filter((w) => len(w) >= 2 && !STOP.has(w));
    const hits = new Set();
    for (let i = 0; i < ws.length; i++) {
      if (tic.has(ws[i]) && !WORLD.has(ws[i])) hits.add(`${ws[i]}×${tic.get(ws[i]).size}`);
      if (i + 1 < ws.length && tic.has(`${ws[i]} ${ws[i + 1]}`)) hits.add(`${ws[i]} ${ws[i + 1]}×${tic.get(`${ws[i]} ${ws[i + 1]}`).size}`);
    }
    for (const [p, s] of phrase) if (s.size >= 6 && !WORLD.has(p) && r.text.includes(p)) hits.add(`${p}×${s.size}`);
    if (hits.size) flag('M-A', [...hits].join(', '));

    // M-B 2문장 패턴: 평서 한 줄 + 짧은 추상 마무리(숫자·사물 없음)
    if (ss.length >= 2 && len(last) <= 22 && !hasDigit(last) && /다[.]?$/u.test(lastPlain) && !/[“"]/u.test(last)) {
      const abs = ABSTRACT_RE.exec(stripQuotes(last));
      const aph = APHORISM_TAIL.exec(last);
      const anaphoric = /(그게|그건|그래서|그러니|이게|이건)/u.test(last);
      if (abs || aph || (anaphoric && len(last) <= 14)) flag('M-B', `끝문장 「${last}」 ${abs ? `추상:${abs[1]}` : ''}${aph ? ` 명언형:${aph[0].trim()}` : ''}${anaphoric ? ' 지시어 마무리' : ''}`.trim());
    }
    // M-C 길이 균일: 3문장 이상, 변동계수 < 0.2
    if (ss.length >= 3) {
      const mean = lens.reduce((a, b) => a + b, 0) / lens.length;
      const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / lens.length);
      if (mean && sd / mean < 0.2) flag('M-C', `길이 ${lens.join('/')} (CV ${(sd / mean).toFixed(2)})`);
    }
    // M-D 동어반복
    const taut = /([가-힣]{1,5})(은|는|도|이|가) (같은 |그냥 |결국 |여전히 )?\1(이|)(다|야|지)[.!?]?/u.exec(body) || /([가-힣]{2,5})(은|는) \1(일|이)\s?뿐/u.exec(body);
    if (taut) flag('M-D', taut[0]);
    // M-E 칵테일
    const ck = COCKTAIL.exec(body);
    if (ck) flag('M-E', ck[0]);
    // M-F 가짜 정밀 숫자: 숫자가 있는데 효과·값 낱말이 없음(서사 기능 없는 숫자 후보)
    if (hasDigit(body) && !/(피해|방어|회복|칩|체력|확률|%|앞면|뒷면|뽑|턴|열기|배|코인|유물|소모품|캔디|알|장|개|번|명|칸|성부|면|막|런|단계|할인|수수료|축의금|걸고|만에)/u.test(body)) flag('M-F', (body.match(/[0-9]+|(하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열|스무|백|천)\s?[가-힣]?/u) || [''])[0]);
    // M-G 명언형 종결 / 일반 주어 선언
    if (!isDialogue || r.kind !== 'dialogue:shop') {
      const ap = APHORISM_TAIL.exec(lastPlain);
      const gs = GENERIC_SUBJ.exec(last.trim());
      if ((ap || gs) && !hasDigit(last)) flag('M-G', `끝문장 「${last}」 ${ap ? ap[0].trim() : ''}${gs ? ` 일반 주어:${gs[1]}` : ''}`.trim());
    }
    // M-H 3 나열
    if (TRIPLE_SENT(ss)) flag('M-H', `짧은 문장 셋 연속 「${ss.slice(-3).join(' ')}」`);
    const tp = TRIPLE_PAR.exec(body) || TRIPLE_ONE.exec(body) || new RegExp(rules.lexicons.triple_list_regex, 'u').exec(body);
    if (tp) flag('M-H', tp[0]);
    // M-I 번역투·AI 문체 표지
    for (const [name, re] of KO_AI) if (re.test(body)) flag('M-I', name);
    if (ELLIPSIS_ANON(r.text, r.kind)) flag('M-I', '이유 없는 … (서술문)');
    // M-J 취소 한 줄
    if (ss.length >= 2 && len(last) <= 14 && UNDERCUT.test(last)) flag('M-J', `끝문장 「${last}」`);
    // M-K 모호한 권위
    const au = AUTHORITY.exec(body);
    if (au) flag('M-K', au[0]);
  } else {
    // 시스템 안내: 장황·중복·동어반복만
    if (ss.length >= 3) flag('SYS-long', `${ss.length}문장`);
    if (lens.some((l) => l > 40)) flag('SYS-long', `문장 ${Math.max(...lens)}자`);
    const dup = ss.length >= 2 && (() => { const a = new Set(words(ss[0]).map(stem)); return words(ss[1]).map(stem).filter((w) => len(w) >= 2 && a.has(w)).length >= 3; })();
    if (dup) flag('SYS-dup', '둘째 문장이 첫 문장 낱말 3개 이상 반복');
    const taut = /([가-힣]{1,5})(은|는|도) \1(이|)(다|야|에요|예요)/u.exec(body);
    if (taut) flag('SYS-taut', taut[0]);
  }
  const lk = lintBy.get(`${r.src}\u0001${r.key}\u0001${r.id ?? ''}`);
  const rec = { uid: r.uid, tier: r.tier, kind: r.kind, src: r.src, key: r.key, name: r.name, system: r.system, allowed: r.allowed, nSent: ss.length, lens, flags, lint: lk ? [...lk.rules] : [], queue: lk ? [...lk.queue] : [], text: r.text };
  out.push(rec);
  const ks = stats.kinds[r.kind] ??= { rows: 0, flagged: 0, sentCounts: {} };
  ks.rows++; if (flags.length) ks.flagged++; ks.sentCounts[ss.length] = (ks.sentCounts[ss.length] || 0) + 1;
}
// 분류별 문장 수 분포 + 이웃 항목 길이 상관(균일 리듬)
for (const [k, v] of Object.entries(stats.kinds)) {
  const seq = out.filter((o) => o.kind === k).map((o) => o.nSent);
  let same = 0; for (let i = 1; i < seq.length; i++) if (seq[i] === seq[i - 1]) same++;
  v.sameAsPrevRatio = seq.length > 1 ? +(same / (seq.length - 1)).toFixed(2) : null;
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `${JSON.stringify({ generated: new Date().toISOString(), rows: out.length, stats, items: out }, null, 1)}\n`);
fs.writeFileSync(NGRAM, `${JSON.stringify(ngramTop, null, 1)}\n`);
const flagged = out.filter((o) => o.flags.length || o.lint.length || o.queue.length).length;
console.log(`metrics: ${out.length}행 · 지표/린트 걸린 행 ${flagged} · 코드별 ${JSON.stringify(stats.flags)}`);
console.log(`ngram: unigram top ${ngramTop.unigram.slice(0, 15).map((x) => `${x.gram}(${x.items})`).join(' ')}`);
console.log(`       bigram top ${ngramTop.bigram.slice(0, 12).map((x) => `${x.gram}(${x.items})`).join(' · ')}`);
console.log(`       tail top ${ngramTop.sentence_tail.slice(0, 12).map((x) => `${x.gram}(${x.items})`).join(' ')}`);
console.log(`       phrase top ${ngramTop.phrase.slice(0, 20).map((x) => `${x.gram}(${x.items})`).join(' ')}`);
if (process.argv[1] && path.resolve(process.argv[1]) !== fileURLToPath(import.meta.url)) { /* module use */ }
