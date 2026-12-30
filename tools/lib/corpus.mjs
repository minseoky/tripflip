// TXT2b 말뭉치 추출기: 플레이어 대면 한글 문구를 출처 태그와 함께 모은다.
//  - data/*.json · data/v2/*.json (필드 경로·항목 ID·종류·화면)
//  - src/client/**, src/shared/** 한글 문자열 리터럴(줄 번호 포함)
//  scope: 'v2' | 'v1-frozen' (기본 검사는 v2 만; includeV1 로 전부)
// 행 형태: { src, key, id, name, kind, screen, scope, line?, text, dead? }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HANGUL = /[가-힣]/u;

const load = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const exists = (p) => fs.existsSync(path.join(ROOT, p));

/** v1 전용 데이터 파일(data/*.json 중 v2 가 data/v2/ 로 대체한 것). flavor·lore 는 v2 도 공유. */
export const V1_DATA_FILES = ['achievements', 'acts', 'bosses', 'coins', 'enemies', 'events', 'help', 'items', 'keywords', 'relics', 'species'];

/** v1 전용 클라이언트·공유 코드(v2 는 별도 파일을 쓴다). 나머지 src/client·src/shared/v2 는 v2 범위. */
const V1_CODE_RE = [
  /^src\/shared\/(?!v2\/)/,
  /^src\/client\/scenes\/battle\.js$/,
  /^src\/client\/battle\/(?!v2\/)/,
  /^src\/client\/tutorial\/(?!v2\/)(battle_|diagrams|scenario|sandbox|force|spotlight|hub_tour|battle_rects)/,
  /^src\/client\/explain\/(detect|targets|logic)\.js$/,
];
const CODE_SKIP_RE = [/\/bgm/, /\/sfx/, /\/debug/, /\/dsp\.js$/, /\/audio\.js$/, /\/diag\.js$/, /\/gfx\//, /\/instruments\.js$/, /\/motifs\.js$/, /\/scenes\/stub\.js$/];

export function codeScope(rel, line = 0, runStartLine = 0) {
  // explain/concepts.js: 전투·상태 카드(BATTLE/STATUS)는 v1 용어(모조·콜), RUN 카드부터가 v2 도 쓰는 런 화면 해설
  if (rel === 'src/client/explain/concepts.js') return runStartLine && line >= runStartLine ? 'v2' : 'v1-frozen';
  return V1_CODE_RE.some((re) => re.test(rel)) ? 'v1-frozen' : 'v2';
}

/** @returns {{rows:object[], dataFiles:string[], codeFiles:string[]}} */
export function extractCorpus() {
  const rows = [];
  const add = (src, key, id, name, kind, screen, text, extra = {}) => {
    if (typeof text !== 'string' || !HANGUL.test(text)) return;
    const scope = extra.scope ?? (V1_DATA_FILES.some((f) => src === `data/${f}.json`) ? 'v1-frozen' : 'v2');
    rows.push({ src, key, id: id ?? null, name: name ?? null, kind, screen, scope, text, ...extra, scope });
  };

  const fileList = [];
  const dataFile = (p, fn) => { if (exists(p)) { fileList.push(p); fn(load(p), p); } };

  // 데이터 파일은 v1(data/)·v2(data/v2/) 같은 구조라 같은 추출기를 prefix 만 바꿔 돌린다.
  const itemFile = (p, arr, kinds) => dataFile(p, (j) => {
    for (const it of j[arr] || []) for (const [field, kind] of Object.entries(kinds)) add(p, field, it.id, it.name, kind, `${arr}:${it.id}`, it[field]);
  });
  for (const dir of ['data', 'data/v2']) {
    dataFile(`${dir}/coins.json`, (j, p) => {
      for (const it of j.coins || []) {
        add(p, 'flavor', it.id, it.name, 'flavor:coin', `coin:${it.id}`, it.flavor);
        for (const f of ['H', 'T']) add(p, `faces.${f}.text`, it.id, it.name, 'system:face', `coin:${it.id}`, it.faces?.[f]?.text);
      }
    });
    itemFile(`${dir}/relics.json`, 'relics', { flavor: 'flavor:relic', text: 'system:relic' });
    itemFile(`${dir}/items.json`, 'items', { flavor: 'flavor:item', text: 'system:item' });
    dataFile(`${dir}/enemies.json`, (j, p) => {
      for (const it of j.enemies || []) {
        const sc = `enemy:${it.id}`;
        add(p, 'flavor', it.id, it.name, 'flavor:enemy', sc, it.flavor);
        add(p, 'quote', it.id, it.name, 'dialogue:enemy', sc, it.quote);
        if (it.lines && typeof it.lines === 'object') for (const [k, v] of Object.entries(it.lines)) add(p, `lines.${k}`, it.id, it.name, 'dialogue:enemy', sc, v); // TXT3: 정예 입장 대사(lines.intro)
        add(p, 'mechanic', it.id, it.name, 'system:mechanic', sc, it.mechanic);
        if (it.vibe && typeof it.vibe === 'object') add(p, 'vibe.text', it.id, it.name, 'system:vibe', sc, it.vibe.text);
        else add(p, 'vibe', it.id, it.name, 'system:vibe', sc, it.vibe);
      }
    });
    dataFile(`${dir}/bosses.json`, (j, p) => {
      for (const it of j.bosses || []) {
        const sc = `boss:${it.id}`;
        add(p, 'flavor', it.id, it.name, 'flavor:boss', sc, it.flavor);
        add(p, 'quote', it.id, it.name, 'dialogue:boss', sc, it.quote);
        add(p, 'mechanic', it.id, it.name, 'system:mechanic', sc, it.mechanic);
        if (it.vibe && typeof it.vibe === 'object') add(p, 'vibe.text', it.id, it.name, 'system:vibe', sc, it.vibe.text);
        for (const k of ['intro', 'death', 'lastWords', 'phaseLine', 'lines']) {
          const v = it[k];
          if (typeof v === 'string') add(p, k, it.id, it.name, 'dialogue:boss', sc, v);
          else if (k === 'lines' && v && typeof v === 'object' && !Array.isArray(v)) for (const [lk, lv] of Object.entries(v)) add(p, `lines.${lk}`, it.id, it.name, 'dialogue:boss', sc, lv); // SLOP3: v2 보스 lines 객체(scene·intro·phase2·death·win·edge·ally)
          else if (Array.isArray(v)) v.forEach((s, i) => add(p, `${k}[${i}]`, it.id, it.name, 'dialogue:boss', sc, typeof s === 'string' ? s : s?.text));
        }
      }
    });
    dataFile(`${dir}/species.json`, (j, p) => {
      for (const it of j.species || []) {
        const sc = `species:${it.id}`;
        add(p, 'flavor', it.id, it.name, 'flavor:species', sc, it.flavor);
        add(p, 'desc', it.id, it.name, 'system:species', sc, it.desc);
        add(p, 'pitch', it.id, it.name, 'system:species', sc, it.pitch);
        add(p, 'subtitle', it.id, it.name, 'system:species', sc, it.subtitle); // SLOP3: 종족 부제(STORY0 ④)
        (it.lines || []).forEach((s, i) => add(p, `lines[${i}]`, it.id, it.name, 'dialogue:species', sc, s));
        for (const jc of it.jobClasses || []) {
          add(p, `jobClasses<${jc.tag}>.line`, it.id, jc.name, 'system:job', sc, jc.line);
          add(p, `jobClasses<${jc.tag}>.feel`, it.id, jc.name, 'flavor:job', sc, jc.feel);
        }
      }
    });
    dataFile(`${dir}/events.json`, (j, p) => {
      for (const ev of j.events || []) {
        const sc = `event:${ev.id}`;
        const body = typeof ev.text === 'string' ? [ev.text] : ev.text || [];
        body.forEach((s, i) => add(p, `text[${i}]`, ev.id, ev.name, 'event:body', sc, s));
        (ev.choices || []).forEach((ch, ci) => {
          add(p, `choices[${ci}].label`, ev.id, ev.name, 'event:choice', sc, ch.label);
          add(p, `choices[${ci}].resultText`, ev.id, ev.name, 'event:result', sc, ch.resultText);
          if (ch.chance && typeof ch.chance === 'object') {
            add(p, `choices[${ci}].chance.resultText`, ev.id, ev.name, 'event:result', sc, ch.chance.resultText);
            add(p, `choices[${ci}].chance.elseText`, ev.id, ev.name, 'event:result', sc, ch.chance.elseText);
          }
        });
      }
    });
    dataFile(`${dir}/keywords.json`, (j, p) => {
      for (const kw of j.keywords || []) {
        add(p, 'short', kw.id, kw.name, 'system:keyword', `keyword:${kw.id}`, kw.short);
        add(p, 'long', kw.id, kw.name, 'system:keyword', `keyword:${kw.id}`, kw.long);
      }
    });
    dataFile(`${dir}/help.json`, (j, p) => (j.lines || []).forEach((l, i) => add(p, `lines[${i}].text`, null, null, 'system:help', 'help', l.text)));
    dataFile(`${dir}/acts.json`, (j, p) => {
      for (const a of j.acts || []) for (const [k, v] of Object.entries(a)) if (typeof v === 'string' && !['id', 'name', 'bg', 'bgm', 'art'].includes(k)) add(p, k, a.id, a.name, 'flavor:act', `act:${a.id}`, v);
    });
    dataFile(`${dir}/achievements.json`, (j, p) => {
      for (const a of j.achievements || []) add(p, 'desc', a.id, a.name, 'system:achievement', `achievement:${a.id}`, a.desc);
    });
  }
  dataFile('data/v2/tips.json', (j, p) => (j.tips || []).forEach((t, i) => add(p, `tips[${i}]`, null, null, 'system:tip', 'tips', typeof t === 'string' ? t : t?.text)));

  // 공유 flavor.json / lore.json (v2 도 읽는다). reward.{gold,skip,relic,item}·badTrip·edge·victory·defeat 는 TXT1a 가 dead 로 분류.
  const DEAD_FLAVOR = /^(reward\.(gold|skip|relic|item)|badTrip|edge|victory|defeat)\b/;
  dataFile('data/flavor.json', (fl, p) => {
    const sub = (kind, screen, prefix, arr, name) => arr.forEach((s, i) => { const key = `${prefix}[${i}]`; add(p, key, screen, name ?? screen, kind, screen, s, DEAD_FLAVOR.test(key) ? { dead: true } : {}); });
    for (const k of Object.keys(fl.shop || {})) if (Array.isArray(fl.shop[k])) sub('dialogue:shop', 'shop', `shop.${k}`, fl.shop[k], '문어 딜러');
    for (const [k, arr] of Object.entries(fl.rest || {})) if (Array.isArray(arr)) sub('flavor:screen', 'rest', `rest.${k}`, arr, '휴식');
    for (const [k, arr] of Object.entries(fl.reward || {})) if (Array.isArray(arr)) sub('flavor:screen', 'reward', `reward.${k}`, arr, '보상');
    for (const k of ['badTrip', 'edge', 'victory', 'defeat']) if (Array.isArray(fl[k])) sub('flavor:screen', k, k, fl[k], k);
    if (Array.isArray(fl.tips)) fl.tips.forEach((s, i) => add(p, `tips[${i}]`, 'tips', 'v1tip', 'system:tip', 'tips', s, { scope: 'v1-frozen' }));
    if (Array.isArray(fl.loreTips)) sub('flavor:lore', 'loreTips', 'loreTips', fl.loreTips, 'loreTip');
    const walk = (node, key, id, kind, screen) => {
      if (typeof node === 'string') add(p, key, id, id, kind, screen, node);
      else if (Array.isArray(node)) node.forEach((v, i) => walk(v, `${key}[${i}]`, id, kind, screen));
      else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) if (!['art', 'id', 'sprite', 'portrait', 'bg', 'bgm'].includes(k)) walk(v, `${key}.${k}`, id, kind, screen);
    };
    for (const k of Object.keys(fl.actIntro || {})) walk(fl.actIntro[k], `actIntro.${k}`, k, 'flavor:narr', `actIntro:${k}`);
    for (const k of Object.keys(fl.speciesVictory || {})) walk(fl.speciesVictory[k], `speciesVictory.${k}`, k, 'flavor:narr', `speciesVictory:${k}`);
    for (const k of ['ending', 'intro', 'actBridge', 'deathLines']) if (fl[k]) walk(fl[k], k, k, 'flavor:narr', k);
  });
  dataFile('data/lore.json', (lore, p) => {
    for (const [cat, d] of Object.entries(lore)) {
      for (const [k, v] of Object.entries(d || {})) {
        if (typeof v === 'string') add(p, `${cat}.${k}`, k, k, 'flavor:lore', `lore:${cat}`, v);
        else if (v && typeof v === 'object') for (const [kk, vv] of Object.entries(v)) add(p, `${cat}.${k}.${kk}`, k, k, 'flavor:lore', `lore:${cat}`, vv);
      }
    }
  });

  // ---- 코드 하드코딩 문구 ----
  const codeFiles = [];
  const walkDir = (dir) => {
    const out = [];
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) out.push(...walkDir(rel));
      else if (e.isFile() && e.name.endsWith('.js')) out.push(rel);
    }
    return out;
  };
  for (const rel of [...walkDir('src/client'), ...walkDir('src/shared')].sort()) {
    if (CODE_SKIP_RE.some((re) => re.test(`/${rel.slice(4)}`))) continue;
    codeFiles.push(rel);
    const source = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const runStart = source.split('\n').findIndex((l) => /^const RUN = \[/u.test(l)) + 1;
    for (const s of extractCodeStrings(source)) {
      // src/shared/** 한글은 검증 오류 메시지·DSL 조각이라 플레이어 문구가 아니다: ui:engine 으로 태그만 하고 린트하지 않는다
      const kind = rel.startsWith('src/shared/') ? 'ui:engine' : rel.includes('/explain/') ? 'ui:explain' : rel.includes('/tutorial/') ? 'ui:tutorial' : rel.includes('/battle') ? 'ui:battle' : 'ui:scene';
      add(rel, `L${s.line}`, null, null, kind, rel, s.text, { line: s.line, scope: codeScope(rel, s.line, runStart) });
    }
  }
  return { rows, dataFiles: fileList, codeFiles };
}

// 줄 단위 토크나이저: 주석(// , /* */)·정규식 리터럴 일부·로그/에러 줄을 건너뛰고 문자열 리터럴을 뽑는다.
const STR_RE = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/gu;
const SKIP_LINE_RE = /\b(throw\b|new Error|console\.|assert|import\s|require\(|warn\(|log\()/u;
export function extractCodeStrings(source) {
  const out = [];
  let inBlock = false;
  const lines = source.split('\n');
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (inBlock) {
      const end = line.indexOf('*/');
      if (end < 0) continue;
      line = line.slice(end + 2);
      inBlock = false;
    }
    // 블록 주석 제거(한 줄 안에서 닫히는 것 + 열리고 안 닫히는 것)
    line = line.replace(/\/\*.*?\*\//gu, ' ');
    const open = line.indexOf('/*');
    if (open >= 0) { line = line.slice(0, open); inBlock = true; }
    const t = line.trim();
    if (!t || t.startsWith('//') || t.startsWith('*')) continue;
    if (SKIP_LINE_RE.test(line)) continue;
    // 줄 끝 // 주석 제거(문자열 안의 // 는 건드리지 않도록 문자열을 먼저 가린다)
    const masked = line.replace(STR_RE, (m) => ' '.repeat(m.length));
    const ci = masked.indexOf('//');
    if (ci >= 0) line = line.slice(0, ci);
    STR_RE.lastIndex = 0;
    for (const m of line.matchAll(STR_RE)) {
      const raw = m[1] ?? m[2] ?? m[3];
      if (raw == null || !HANGUL.test(raw)) continue;
      const text = raw.replace(/\\n/gu, ' ⏎ ').replace(/\\(['"`\\])/gu, '$1');
      if (text.replace(/[^가-힣]/gu, '').length < 1 || text.length < 2) continue;
      out.push({ line: i + 1, text });
    }
  }
  return out;
}

// ---------------------------------------------------------------- 문장 분리·종결 분류
export function makeSplitter(rules) {
  const split = new RegExp(rules.sentence_split, 'u');
  const quoted = new RegExp(rules.quoted_span, 'gu');
  // TXT1c: 중첩 `${a ? `−${b}` : c}` 도 한 자리표시자('00')로 — 괄호 깊이를 세어 짝이 맞는 `}` 까지 지운다
  const holes = (t) => {
    let out = '';
    for (let i = 0; i < t.length; i++) {
      if (t[i] === '$' && t[i + 1] === '{') {
        let d = 0; let j = i + 1;
        for (; j < t.length; j++) { if (t[j] === '{') d++; else if (t[j] === '}' && --d === 0) break; }
        out += '00'; i = j;
      } else out += t[i];
    }
    return out;
  };
  const placeholders = (t) => holes(t).replace(/\s*⏎\s*/gu, ' ');
  const sentences = (text) => {
    const t = placeholders(text).replace(/\n+/gu, ' ');
    const out = t.split(split).map((s) => s?.trim()).filter(Boolean);
    return out.length ? out : [t.trim()];
  };
  const unquote = (t) => t.replace(quoted, ' ').replace(/[『』]/gu, '');
  return { sentences, unquote, placeholders };
}

/** 문장 종결 분류: 합쇼·해요·다·지·반말·의문·명령·명사 */
export function endingClass(sentence) {
  let s = sentence.replace(/[\s.!?…”’』」)]+$/u, '').replace(/\s*\([^)]*\)$/u, '').replace(/\s+/gu, ' ');
  if (/(습니다|(?<!아)니다|세요|십시오|습니까|ㅂ시다)$/u.test(s)) return '합쇼';
  if (/(요|죠)$/u.test(s) && !/(필요|중요|소요|수요|주요|불필요)$/u.test(s)) return '해요';
  if (/다$/u.test(s)) return '다';
  if (/(까|냐)$/u.test(s) || (/[?]/u.test(sentence) && /(니|나|가)$/u.test(s))) return '의문';
  // 반말: 체언 끝(…지/…어/…아/…야)과 헷갈리지 않도록 두 어절 이상일 때만
  // 체언 끝(방어·피해·시야)과 헷갈리지 않도록 명백한 반말 어미만 본다
  if (s.includes(' ') && (/(이야|거야|했어|았어|었어|겠어|있어|없어|같아|좋아|싫어|알아|몰라|줘|봐|래|네|거든|잖아|니까|더라|구나|군|걸|겠지|있지|없지|하지|않지|되지|이지|할게|할래|거지)$/u.test(s) || (s.length >= 4 && /[가-힣]야$/u.test(s)))) return '반말';
  if (s.includes(' ') && /(지|데)$/u.test(s)) return '지';
  if (/(라|마|자)$/u.test(s) && s.includes(' ')) return '명령';
  return '명사';
}
