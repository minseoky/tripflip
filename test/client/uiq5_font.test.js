// UIQ5: 또렷(비픽셀) 글꼴 토글 — 설정 저장/복원, 모드별 tipFonts, 같은 폭 안에서 줄 수·높이가 늘지 않음, 텍스트 레이어 대기열, 폰트 번들 크기.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { statSync, readFileSync } from 'node:fs';
import { createSave, validateSave, repairSave, setSettings, SETTING_FONT_MODES } from '../../src/shared/save.js';
import { createState } from '../../src/client/state.js';
import { FONTS, setFontMode, markCleanReady, fontMode, uiFont, uiNum, pxKey, measureText, wrapText, drawText, setTextLayer, peekTextLayer, clearTextLayer, cutTextLayer, flushTextLayer } from '../../src/client/text.js';
import { tipFonts, tipLh, setTipSize, TIP_LH } from '../../src/client/gfx/tipfont.js';
import { FONT_MODES } from '../../src/client/scenes/settings.js';
import { coinTipModel } from '../../src/client/gfx/coins.js';
import { contentV2 } from '../helpers/c1_v2.js';

after(() => { setFontMode('pixel'); markCleanReady(false); setTipSize('normal'); setTextLayer(null); });

describe('설정 fontMode 저장/복원', () => {
  test('UI 선택지 == 검증 허용값, 없으면 pixel(옛 세이브 유효)', () => {
    assert.deepEqual(FONT_MODES.map(([v]) => v), [...SETTING_FONT_MODES]);
    const save = createSave({ nick: 'tester', now: 1, ageConfirmed: true });
    assert.ok(validateSave(save).ok);
    assert.equal(save.settings.fontMode, undefined);
  });
  test('pixel|clean 왕복: setSettings → validate → JSON → repairSave 가 버리지 않는다', () => {
    for (const v of SETTING_FONT_MODES) {
      const saved = setSettings(createSave({ nick: 'a', now: 1 }), { fontMode: v }, 2);
      assert.ok(validateSave(saved).ok, v);
      const rep = repairSave(JSON.parse(JSON.stringify(saved)), 3);
      assert.deepEqual(rep.dropped, []);
      assert.equal(rep.save.settings.fontMode, v);
    }
    assert.throws(() => setSettings(createSave({ nick: 'a', now: 1 }), { fontMode: 'huge' }, 2), /fontMode/);
    const bad = setSettings(createSave({ nick: 'a', now: 1 }), { fontMode: 'clean' }, 2);
    bad.settings.fontMode = 'huge';
    assert.ok(!validateSave(bad).ok);
  });
  test('state.patchSettings 가 onSettings 로 모드를 적용하고, 다시 로드해도 복원된다', () => {
    let blob = createSave({ nick: 'a', now: 1 });
    const saveSync = { set: (s) => { blob = JSON.parse(JSON.stringify(s)); }, load: () => blob };
    const seen = [];
    const st = createState({ saveSync, onSettings: (s) => { seen.push(s.fontMode); setFontMode(s.fontMode); } });
    st.loadSave();
    markCleanReady(true);
    st.patchSettings({ fontMode: 'clean' });
    assert.equal(fontMode(), 'clean');
    const st2 = createState({ saveSync, onSettings: (s) => setFontMode(s.fontMode) });
    st2.loadSave(); // 새 세션(저장본에서 복원)
    assert.equal(st2.settings.fontMode, 'clean');
    assert.equal(fontMode(), 'clean');
    st.patchSettings({ fontMode: 'pixel' });
    assert.equal(fontMode(), 'pixel');
    assert.deepEqual(seen.slice(-2), ['clean', 'pixel']);
  });
});

describe('모드별 글꼴 키', () => {
  test('글꼴 파일이 준비 전이면 clean 요청이어도 pixel(측정·그리기 일치)', () => {
    markCleanReady(false);
    setFontMode('clean');
    assert.equal(fontMode(), 'pixel');
    assert.equal(uiFont('md'), 'md');
    assert.equal(tipFonts().body, 'md');
  });
  test('clean: 본문·보조·수치만 또렷, 제목·lg 는 픽셀', () => {
    markCleanReady(true);
    setFontMode('clean');
    setTipSize('normal');
    assert.equal(uiFont('md'), 'cmd');
    assert.equal(uiFont('sm'), 'csm');
    assert.equal(uiFont('lg'), 'lg');
    assert.equal(uiNum(), 'cnum');
    const f = tipFonts();
    assert.deepEqual({ ...f }, { title: 'lg', body: 'cmd', sub: 'csm', num: 'cnum' });
    setTipSize('large');
    assert.equal(tipFonts().sub, 'cmd');
    setTipSize('normal');
  });
  test('또렷 글꼴 줄 높이는 대응 픽셀 폰트와 같다(패널 높이 불변)', () => {
    for (const lv of ['normal', 'large', 'legacy']) {
      for (const k of ['cmd', 'csm', 'cnum']) assert.equal(TIP_LH[lv][k], TIP_LH[lv][pxKey(k)], `${lv}.${k}`);
    }
    for (const k of ['cmd', 'csm', 'cnum']) assert.equal(FONTS[k].lh, FONTS[pxKey(k)].lh);
    assert.equal(tipLh('cmd'), tipLh('md'));
  });
});

describe('같은 폭 안에서 줄 수가 늘지 않는다', () => {
  const sample = ['열기가 있을 때 던지면 터질 수 있어요. 터지면 판 위의 코인이 모두 사라지고 체력을 잃고 열기는 0이 돼요.', '지금 정산하면 피해 12 · 방어 6 · 배수 ×1.3 — 판 위의 코인이 차례로 효과를 내고 턴이 끝나요.'];
  test('한글 본문: 측정 폭 cmd ≤ md, csm ≤ sm, 줄 수도 ≤', () => {
    markCleanReady(true);
    for (const t of sample) {
      assert.ok(measureText(t, 'cmd') <= measureText(t, 'md'), 'cmd 폭');
      assert.ok(measureText(t, 'csm') <= measureText(t, 'sm'), 'csm 폭');
      for (const w of [168, 184, 200]) assert.ok(wrapText(t, w, 'cmd').length <= wrapText(t, w, 'md').length, `줄 수 @${w}`);
    }
  });
  test('모든 코인 툴팁 높이: clean ≤ pixel (폭 동일)', () => {
    const C = contentV2();
    const ids = C.listCoins ? C.listCoins().map((c) => c.id) : [];
    assert.ok(ids.length > 50);
    let worse = 0;
    for (const id of ids) {
      const view = C.coinView({ id, up: { H: 0, T: 0 }, merged: false });
      const bust = { kind: 'risk', lines: ['이번 토스 터짐 12%', '앞면이면 15% · 뒷면이면 9%'] };
      markCleanReady(false); setFontMode('pixel');
      const px = coinTipModel(view, { odds: { pH: 69, pJ: 2 }, bust });
      markCleanReady(true); setFontMode('clean');
      const cl = coinTipModel(view, { odds: { pH: 69, pJ: 2 }, bust });
      assert.equal(cl.w, px.w, `${id} 폭`);
      if (cl.h > px.h) { worse++; assert.ok(cl.h - px.h <= 14, `${id} 높이 ${px.h} → ${cl.h}`); }
    }
    assert.ok(worse <= ids.length * 0.05, `clean 이 더 높은 코인 ${worse}개`);
  });
});

describe('텍스트 레이어', () => {
  const mkG = () => ({ globalAlpha: 1, getTransform: undefined });
  test('레이어 컨텍스트가 아니거나 준비 전이면 대응 픽셀 폰트로 그린다(대기열에 안 쌓임)', () => {
    markCleanReady(true);
    const g = mkG();
    setTextLayer(g);
    const calls = [];
    const other = { globalAlpha: 1, drawImage: (...a) => calls.push(a) };
    // 오프스크린 컨텍스트(레이어 g 가 아님): 픽셀 글리프 경로 → 팩토리 캔버스가 없어 예외일 수 있으니 대기열만 확인
    try { drawText(other, '또렷', 0, 0, { font: 'cmd' }); } catch { /* 캔버스 없음 */ }
    assert.equal(peekTextLayer().length, 0);
  });
  test('레이어 g 에 그리면 줄 단위로 쌓이고 clear/cut 으로 비운다', () => {
    markCleanReady(true);
    const g = mkG();
    setTextLayer(g);
    const r = drawText(g, '첫째 줄\n둘째 줄', 10, 20, { font: 'cmd', color: '#fff', shadow: true });
    assert.equal(r.lines, 2);
    const q = peekTextLayer();
    assert.equal(q.length, 2);
    assert.equal(q[0].t, '첫째 줄');
    assert.ok(q[1].y > q[0].y, '줄 간격');
    assert.ok(q[0].sh, '그림자 색');
    cutTextLayer(0, 0, 640, 25); // 첫 줄만 겹침
    assert.equal(peekTextLayer().length, 1);
    clearTextLayer();
    assert.equal(peekTextLayer().length, 0);
    drawText(g, '지움', 0, 0, { font: 'cmd', alpha: 0.5 });
    assert.equal(peekTextLayer()[0].a, 0.5);
  });
  test('flush 는 화면 해상도 폰트 크기로 그리고 대기열을 비운다', () => {
    markCleanReady(true);
    const g = mkG();
    setTextLayer(g);
    drawText(g, '글', 10, 20, { font: 'cmd', color: '#abc' });
    const log = [];
    const c = { save() {}, restore() {}, fillText: (t, x, y) => log.push([t, x, y]), set font(v) { log.push(['font', v]); }, set fillStyle(v) {}, set globalAlpha(v) {}, set textBaseline(v) {}, set textAlign(v) {} };
    flushTextLayer(c, 2, 0, 0);
    assert.ok(log.some(([k, v]) => k === 'font' && /^26px PretendardUI/.test(v)), JSON.stringify(log[0])); // 13px × 2
    assert.equal(log.find(([t]) => t === '글')[1], 20);
    assert.equal(peekTextLayer().length, 0);
  });
});

describe('번들', () => {
  test('Pretendard 서브셋 ≤ 700KB, 라이선스 파일 동봉, 외부 URL 없음', () => {
    const dir = new URL('../../assets/fonts/', import.meta.url);
    const sz = ['PretendardRegular.woff2', 'PretendardSemiBold.woff2'].map((f) => statSync(new URL(f, dir)).size);
    assert.ok(sz.every((n) => n > 50000), '서브셋이 비어 있지 않다');
    assert.ok(sz[0] + sz[1] <= 700 * 1024, `번들 ${sz[0] + sz[1]}`);
    assert.match(readFileSync(new URL('LICENSE-Pretendard.txt', dir), 'utf8'), /SIL OPEN FONT LICENSE/i);
    const text = readFileSync(new URL('../../src/client/text.js', import.meta.url), 'utf8');
    assert.ok(!/https?:\/\//.test(text.split('\n').filter((l) => /FONT_FILES/.test(l)).join('')), '폰트 URL 은 정적 경로');
  });
});
