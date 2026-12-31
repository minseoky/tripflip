// INTRO3E(W6 병합) — 1500 f 정본: 컷·샷 연속, 목록 중복 0, 자막 훅·오디오 큐 = 콘티 §3, 평면본 최신, 좌우 블록 전수, 늦은 트랙의 앞 구간 값 = 장면 기본값, 실루엣 대상.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mergeCheck, CONTI_TEXT_HOOKS } from '../intro3e_merge.mjs';
import { evalTrack } from '../../../assets/intro3d/scene/timeline.js';

const root = new URL('../../../assets/intro3d/', import.meta.url);
const raw = JSON.parse(fs.readFileSync(new URL('timeline.json', root), 'utf8'));
const R = mergeCheck(raw);
const tl = R.tl;
const P = (n, f) => evalTrack(tl.tracks[n], f);

test('병합 점검 위반 0(컷·샷 연속, 이름 중복, 컷 밖 항목, 콘티 자막 훅·오디오 큐, 연속 경계 튐)', () => {
  assert.deepEqual(R.errors, []);
  assert.equal(tl.meta.frames, 1500);
  assert.deepEqual(tl.cutTable.map((c) => [c.id, c.start, c.end, c.cutIn]), [
    ['c1', 0, 179, true], ['c2', 180, 329, true], ['c3', 330, 509, true], ['c4', 510, 629, true],
    ['c5', 630, 899, false], ['c6', 900, 1109, false], ['c7', 1110, 1289, false], ['c8', 1290, 1499, false]]);
});

test('자막 훅 T1–T4 = 콘티 §3(프레임·문구 키만 — 글자는 영상에 없음), id 중복 0', () => {
  assert.deepEqual(tl.textHooks.map((h) => ({ id: h.id, from: h.from, to: h.to, key: h.key })), CONTI_TEXT_HOOKS);
});

test('평면 정본 timeline_1500.json = 해석본(생성기 재실행 필요 여부)', () => {
  const file = JSON.parse(fs.readFileSync(new URL('timeline_1500.json', root), 'utf8'));
  const { generated, ...meta } = file.meta;
  assert.ok(generated);
  assert.deepEqual({ ...file, meta }, JSON.parse(JSON.stringify(tl)));
});

test('SCENARIO.md INTRO3 기계 검사 블록 셋이 C1–C8 모든 샷을 정확히 한 번씩, 해석본과 같게 덮는다', () => {
  const scen = fs.readFileSync(new URL('SCENARIO.md', root), 'utf8');
  const blocks = {};
  for (const tag of ['INTRO3', 'INTRO3D', 'INTRO3C']) {
    const m = scen.match(new RegExp(`### 기계 검사 블록\\(${tag}\\)[\\s\\S]*?\`\`\`json\\n([\\s\\S]*?)\`\`\``));
    assert.ok(m, `블록 ${tag} 없음`);
    for (const [id, hands] of Object.entries(JSON.parse(m[1]))) {
      assert.ok(!(id in blocks), `샷 ${id} 가 두 블록에`);
      blocks[id] = hands;
    }
  }
  assert.deepEqual(blocks, Object.fromEntries(tl.shots.map((s) => [s.id, s.hands])));
});

test('늦게 시작하는 트랙(스파이크 기본 없음)의 앞 구간 값 = main.js 기본값(책상 봉지 결함 회귀)', () => {
  const main = fs.readFileSync(new URL('scene/main.js', root), 'utf8');
  const defs = {};
  for (const m of main.matchAll(/A\('([\w.]+)', f, ([^)]+)\)/g)) { try { defs[m[1]] = JSON.parse(m[2]); } catch { /* 식 기본값은 건너뜀 */ } }
  // 의미상 같은 기본: wall.tint null = [1,1,1](배율 없음), glim.fillStage 는 glim.sprite 0 동안 쓰이지 않음
  const same = { 'wall.tint': [1, 1, 1] };
  const unused = new Set(['glim.fillStage']);
  for (const l of R.late) {
    if (unused.has(l.track) || !(l.track in defs)) continue;
    assert.deepEqual(l.valueBefore, same[l.track] ?? defs[l.track], `${l.track} 앞 구간(0–${l.firstKey - 1}) 값`);
  }
  // 책상 봉지: 손에 들리기(582) 전에는 보이고(bag.desk 1·held 0), C6 부터 다시 나타나지 않음
  for (const f of [0, 179, 180, 300, 329, 330, 500, 581]) { assert.equal(P('bag.desk', f), 1, `bag.desk @${f}`); assert.equal(P('bag.held', f), 0); }
  for (const f of [900, 1109, 1300, 1499]) assert.equal(P('bag.desk', f), 0, `bag.desk @${f}`);
});

test('실루엣 대상 = 콘티 §4.3(히어로 C4 629 · C5 640/660/680, 왼손 C3, 대조군 집은 손) + 정준 4', () => {
  const has = (hand, f, pred = () => true) => tl.silhouetteChecks.some((c) => c.hand === hand && c.frames.includes(f) && pred(c));
  for (const f of [629, 640, 660]) assert.ok(has('R', f, (c) => c.expect === 5 && c.bag), `R ${f}`);
  assert.ok(has('R', 680, (c) => c.expect >= 3 && c.bag));
  for (const f of [330, 380, 430, 500]) assert.ok(has('L', f, (c) => c.expect === 5));
  assert.ok(tl.silhouetteChecks.some((c) => c.hand === 'R' && c.expectMax != null && c.frames.every((f) => f >= 330 && f <= 509)));
  assert.equal(tl.silhouetteCanonicalExtra.length, 4);
  // 실루엣 프레임에서 그 손이 화면에 있다
  for (const c of tl.silhouetteChecks) for (const f of c.frames) assert.equal(P(c.hand === 'R' ? 'hand.visible' : 'handL.visible', f), 1, `${c.hand} ${f}`);
});

test('의도된 flicker 11건·단계(깜빡임 3·lofi 2·픽셀 4·글림)·홀드 = 콘티 §4.3 예외 목록', () => {
  assert.equal(tl.flicker.length, 11);
  assert.deepEqual(tl.flicker.map((e) => e.frames[0]), [31, 77, 101, 318, 376, 402, 456, 560, 703, 780, 846]);
  const steps = new Set(tl.intendedSteps.map((s) => s.name));
  for (const n of ['blink_close', 'blink_black', 'blink_open', 'lofi_res_up_1', 'lofi_res_up_2', 'pixel_step_1', 'pixel_step_2', 'pixel_step_3', 'pixel_step_4', 'glim_turn']) assert.ok(steps.has(n), n);
  assert.deepEqual(tl.holdFrames, [1498, 1499]);
});
