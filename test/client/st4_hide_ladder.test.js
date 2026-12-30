// ST4: 진엔딩(스토리 승리 3회) 전에는 진행률·난이도·잠금 조건·도전 모드가 화면 모델에 나오지 않고, 3회 뒤엔 정상 노출.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadRealContent } from '../helpers/content_loader.js';
import { createSave } from '../../src/shared/save.js';
import { buildCodex, CODEX_TABS } from '../../src/client/meta/model.js';
import { settleRun } from '../../src/client/meta/settle.js';
import { fakeSummary, fakeRun } from '../../src/client/meta/fake.js';
import { buildUnlockCards } from '../../src/client/meta/unlockcards.js';
import { endingBeats } from '../../src/client/story.js';
import { ladderHidden, depthLabel } from '../../src/client/meta/ladder.js';
import { unlockHint, modeChoices } from '../../src/client/scenes/speciesselect.js';
import { hubStatRows, hubModeLabel } from '../../src/client/scenes/hub.js';

const content = await loadRealContent();
const flavor = JSON.parse(fs.readFileSync(new URL('../../data/flavor.json', import.meta.url), 'utf8'));
const withClears = (n) => { const s = createSave({ nick: 't', now: 1000 }); s.story.clears.major = n; return s; };
/** 진엔딩 전 화면에 나오면 안 되는 문자열(정본은 이 테스트). */
const LADDER_FORBIDDEN = ['도즈', 'Trip Depth', 'AFTER TRIP', '진엔딩', '남은', '회 더', '해금:', '난이도', '격파한다', '승리한다', '하우스 파산', '한 알 더', '중독', '과다 복용'];
const bad = (text) => LADDER_FORBIDDEN.filter((w) => String(text).includes(w));

test('진엔딩 전(승리 0·1·2회): 도감 모든 탭 이름·잠금 문구에 금지 문자열이 없다', () => {
  for (const n of [0, 1, 2]) {
    const save = withClears(n);
    assert.equal(ladderHidden(save), true);
    for (const t of CODEX_TABS) {
      for (const e of buildCodex(content, save, t.id)) {
        if (e.discovered) continue;
        assert.deepEqual(bad(`${t.id === 'achievements' ? e.name : ''} ${e.lockText}`), [], `${n}회 ${t.id} ${e.id}: ${e.name} / ${e.lockText}`);
      }
    }
  }
});

test('진엔딩 전: 미달성 업적은 이름·조건·진행이 가려지고(masked), 달성한 업적은 그대로', () => {
  const save = withClears(1);
  const first = content.listAchievements()[0];
  save.achievements = { [first.id]: 1000 };
  const list = buildCodex(content, save, 'achievements');
  const done = list.find((e) => e.id === first.id);
  assert.equal(done.name, first.name);
  assert.equal(done.masked, false);
  const open = list.filter((e) => e.id !== first.id);
  assert.ok(open.length > 5 && open.every((e) => e.masked === true && e.name === '???' && e.lockText === ''));
});

test('진엔딩 뒤(승리 3회): 업적 조건·잠금 조건이 정상 노출', () => {
  const save = withClears(3);
  assert.equal(ladderHidden(save), false);
  const ach = buildCodex(content, save, 'achievements');
  assert.ok(ach.every((e) => !e.masked && e.name !== '???' && e.lockText));
  assert.ok(ach.some((e) => e.lockText.includes('도즈') || e.lockText.includes('Trip Depth')));
  const rare = buildCodex(content, save, 'coins').find((c) => c.id === 'RAR_golden_edge');
  assert.match(rare.lockText, /^해금: 업적 「/);
});

test('종족 선택 잠금 문구: 진엔딩 전엔 조건 없이 일반 문구, 뒤엔 업적 조건', () => {
  const locked = content.listSpecies().find((s) => s.unlock && s.unlock.ach);
  for (const n of [0, 2]) assert.deepEqual(bad(unlockHint(content, locked, withClears(n))), []);
  assert.match(unlockHint(content, locked, withClears(3)), /^해금: 업적 「/);
});

test('첫 클리어 결과 카드: 진엔딩 전엔 종족 해금·업적 달성 카드가 없고(해금 자체는 그대로), 뒤엔 정상', () => {
  const save = withClears(0);
  const res = settleRun(content, save, fakeSummary(content, { victory: true }), { run: fakeRun(content), now: 9000 });
  assert.ok(res.unlocked.some((u) => u.type === 'species') || res.achievements.length > 0, '해금 자체는 일어난다');
  const hidden = buildUnlockCards(content, res, { hideLadder: true });
  for (const c of hidden) {
    assert.ok(c.type !== 'species' && c.type !== 'ach', c.type);
    assert.deepEqual(bad(`${c.label} ${c.title} ${c.text} ${c.toast}`).filter((w) => w !== '해금:'), []); // 코인·유물 해금 카드는 정상 보상
  }
  const shown = buildUnlockCards(content, res, { hideLadder: false });
  assert.ok(shown.some((c) => c.type === 'species') || shown.some((c) => c.type === 'ach'));
});

test('후일담 제목: 진엔딩 전엔 제목 없음, 뒤엔 제목', () => {
  const hid = endingBeats(flavor, { speciesId: 'SP_glim', dose: 5, showTitle: false });
  assert.equal(hid.some((b) => b.title), false);
  assert.equal(endingBeats(flavor, { speciesId: 'SP_glim', dose: 5, showTitle: true }).at(-1).title, '중독');
});

test('허브 기록 행·모드 라벨·결과 Depth 라벨: 진엔딩 전 비노출, 뒤엔 노출', () => {
  const totals = { runs: 3, wins: 1, best: 100 };
  for (const n of [0, 1, 2]) {
    const save = withClears(n);
    save.unlocks.doseMax = 4;
    assert.deepEqual(bad(JSON.stringify(hubStatRows(totals, save))), []);
    assert.equal(hubModeLabel({ dose: 0 }, save), '');
    assert.equal(depthLabel({ dose: 3 }, save), '');
    assert.equal(modeChoices(save).length, 1);
  }
  const open = withClears(3);
  open.unlocks.doseMax = 4;
  assert.ok(hubStatRows(totals, open).some(([k]) => k.includes('Trip Depth')));
  assert.equal(hubModeLabel({ dose: 0 }, open), '스토리');
  assert.equal(hubModeLabel({ dose: 3 }, open), 'AFTER TRIP · Trip Depth 3');
  assert.equal(depthLabel({ dose: 3 }, open), ' · Trip Depth 3');
  assert.equal(modeChoices(open).length, 2);
});

test('업적 토스트: 진엔딩 전엔 내지 않고, 뒤엔 낸다', async () => {
  const { installAchievementWatcher } = await import('../../src/client/meta/achwatch.js');
  for (const [n, want] of [[0, 0], [2, 0], [3, 1]]) {
    const save = withClears(n);
    const run = fakeRun(content);
    run.outcome = null; run.screen = 'map'; run.stats = { ...run.stats, bosses: 1 };
    const toasts = [];
    const st = { save, commitRun: () => true };
    const off = installAchievementWatcher({ content, state: st, ui: { toast: (m) => toasts.push(m) }, audio: { playSfx() {} } });
    st.commitRun(run);
    assert.equal(toasts.length > 0 ? 1 : 0, want, `${n}회`);
    off();
  }
});
