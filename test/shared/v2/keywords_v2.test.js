// Rules v2 — 키워드 사전 36개와 폐기어(스켈레톤).
// 활성: KEYWORDS_V2 목록(36·그룹 13/8/5/5/5), RETIRED_TERMS 목록, 이전으로 **생성된 면 텍스트**에 폐기어 없음.
// todo: 사람이 쓰는 문자열(유물·소모품 문구, 종족 설명, data/v2/keywords.json)은 3단계 데이터 이전·수동 33건 반영 후 활성화.
// 근거: REDESIGN_V2 §5.2(키워드 74 → 36, 폐기어는 aliases 로만)·§6.3(유물 문구 재검토)·§6.8·§8(키워드 사전 36항목).
// 계약: API_CONTRACT_V2 §16, 결정 D14.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { hasRealContent, loadRealRaw, fixtureRaw } from '../../helpers/index.js';
import { loadV2 } from '../../helpers/v2.js';

let V;
describe('Rules v2 · keywords(36·폐기어)', () => {
  before(async () => {
    V = await loadV2();
  });

  const GROUPS = {
    core: ['코인', '면', '잭팟', '던지기', '판', '열기', '배수', '터짐', '정산', '뽑기', '체력', '방어', '피해'],
    status: ['힘', '약화', '취약', '용해', '가시', '축복', '징크스', '불씨'],
    coin: ['뒤집기', '복제', '연속', '일회용', '소진', '식히기'],
    intent: ['공격', '방어', '강화 예고', '방해', '소환', '달아오름'], // DIFF1: 적이 내 열기를 올리는 의도 // FX27: '강화' 는 코인 강화(업그레이드)와 같은 낱말이라 의도 쪽을 '강화 예고' 로
    run: ['하우스 칩', '유물', '소모품', '정예', '보스', '배드 바이브'], // FX68
  };
  const RETIRED = ['트립', '배드 트립', '안전선', '모조', '푸시', '콜', '행운', '예지', '비전', '가장자리', '에지', '공명', '리토스', '착지', '테이블', '민첩', '허약', '재생', '기절', '표적', '글리치', '혼미', '틸트', '냉정', '과열'];

  // 폐기어 검사: 한글 낱말 경계 근사(앞뒤가 한글 음절이 아닌 곳) — "콜" 이 "콜라" 안에서 걸리지 않게.
  function retiredIn(text) {
    return RETIRED.filter((w) => new RegExp(`(^|[^가-힣])${w}($|[^가-힣]|[은는이가을를의도만과와로으])`).test(text));
  }

  describe('§16 KEYWORDS_V2 — 39개', () => {
    test('39 항목, id 유일, 그룹별 13·8·6·6·6, 용어 순서 = REDESIGN §5.2', () => {
      assert.equal(V.KEYWORDS_V2.length, 39);
      assert.equal(new Set(V.KEYWORDS_V2.map((k) => k.id)).size, 39);
      for (const [g, terms] of Object.entries(GROUPS)) {
        assert.deepEqual(V.KEYWORDS_V2.filter((k) => k.group === g).map((k) => k.term), terms, g);
      }
    });
    test('고유 용어 38개(방어는 핵심·의도에 각각, D14)', () => {
      assert.equal(new Set(V.KEYWORDS_V2.map((k) => k.term)).size, 38);
    });
    test('키워드 용어에 폐기어가 없다', () => {
      for (const k of V.KEYWORDS_V2) assert.deepEqual(retiredIn(k.term), [], k.term);
    });
  });

  describe('§16 RETIRED_TERMS', () => {
    test('REDESIGN §5.2 폐기어 목록 포함(트립·안전선·모조·콜·행운·예지·가장자리·공명 …)', () => {
      for (const w of RETIRED) assert.ok(V.RETIRED_TERMS.includes(w), w);
    });
  });

  describe('생성된 면 텍스트에 폐기어 없음(데이터 이전 직후 활성)', () => {
    test('픽스처 이전 결과', () => {
      const out = V.migrateContentV2(fixtureRaw());
      for (const c of out.content.coins.coins) {
        for (const f of [c.faces.H, c.faces.T, c.up?.H, c.up?.T].filter(Boolean)) assert.deepEqual(retiredIn(f.text), [], `${c.id}: ${f.text}`);
      }
    });
    test('실제 데이터 이전 결과(코인 90 의 면·강화면 전부)', { skip: hasRealContent() ? false : 'data/*.json 없음' }, () => {
      const out = V.migrateContentV2(loadRealRaw());
      const bad = [];
      for (const c of out.content.coins.coins) {
        for (const f of [c.faces.H, c.faces.T, c.up?.H, c.up?.T].filter(Boolean)) {
          const hit = retiredIn(f.text);
          if (hit.length) bad.push(`${c.id}: ${f.text} (${hit})`);
        }
      }
      assert.deepEqual(bad, []);
    });
  });

  describe('3단계(데이터 일괄 이전·수동 33건) 후 활성화', () => {
    test.todo('유물 60 의 text 에 폐기어 없음 — 사유: §6.3 자동 용어 치환 뒤에도 문장 단위 재검토(수동)가 필요해 지금은 TEXT_REVIEW 경고만 낸다');
    test.todo('소모품 15 의 text 에 폐기어 없음 — 사유: ITM_oracle_lens(예지 렌즈) 수동 재설계 전');
    test.todo('종족 6 의 desc 가 §6.7 한 줄 설명과 같고 폐기어 없음 — 사유: 종족은 전부 수동(§6.7)');
    test.todo('data/v2/keywords.json 이 36 항목이고 폐기어는 aliases 에만 — 사유: data/v2/ 는 3단계에서 생성');
    test.todo('클라이언트 glossary·keyword_coverage 금지어에 폐기어 추가 — 사유: §8 클라이언트 단계(test/client/*) 소관');
    test('이름(name)·flavor·이벤트 서사는 검사 대상이 아니다(P5: 이름 보존 — 예 행운 페니, 콜 카드)', { skip: hasRealContent() ? false : 'data/*.json 없음' }, () => {
      const out = V.migrateContentV2(loadRealRaw());
      const names = out.content.coins.coins.map((c) => c.name);
      assert.ok(names.includes('행운 페니'), '이름은 바뀌지 않는다');
    });
  });
});
