// FX66: 도감 상세 패널 — 코인 그림·설명 상자 자리가 코인과 무관하게 같고, 상자 안 스크롤 모델이 맞는지.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detailLayout, thumbRect, hintFlags, createScroll, COIN_SIZE, BOX_PAD } from '../../src/client/scenes/codex_panel.js';

const DET = { x: 408, y: 92, w: 220, h: 258 };

describe('FX66 상세 레이아웃', () => {
  const L = detailLayout(DET, 184);
  it('코인 그림은 패널 가로 중앙·고정 크기', () => {
    assert.equal(L.coin.w, COIN_SIZE);
    assert.equal(L.coin.x + L.coin.w / 2, DET.x + DET.w / 2);
    assert.ok(L.coin.y >= DET.y);
  });
  it('설명 상자는 코인 밑·패널 안·좌우 여백 같음·가로 중앙', () => {
    assert.ok(L.box.y >= L.coin.y + L.coin.h);
    assert.ok(L.box.y + L.box.h <= DET.y + DET.h);
    assert.equal(L.box.x - DET.x, DET.x + DET.w - (L.box.x + L.box.w));
    assert.equal(L.content.x - L.box.x, BOX_PAD);
    assert.equal(L.box.w, 184 + BOX_PAD * 2);
  });
  it('같은 입력이면 항상 같은 값(코인 id·발견 여부에 의존하지 않는다)', () => {
    assert.deepEqual(detailLayout(DET, 184), L);
  });
  it('스크롤바 트랙은 상자 안쪽, 클립은 상자 안', () => {
    assert.ok(L.bar.x + L.bar.w <= L.box.x + L.box.w);
    assert.ok(L.clip.x > L.box.x && L.clip.y > L.box.y && L.clip.x + L.clip.w < L.box.x + L.box.w && L.clip.y + L.clip.h < L.box.y + L.box.h);
    assert.ok(L.bar.y >= L.clip.y && L.bar.y + L.bar.h <= L.clip.y + L.clip.h);
  });
});

describe('FX66 스크롤 모델', () => {
  it('내용이 뷰보다 클 때만 스크롤 가능, 아니면 모든 입력이 무시된다', () => {
    const s = createScroll();
    s.setView(200); s.setContent(150);
    assert.equal(s.canScroll(), false);
    assert.equal(s.wheel(100), 0);
    assert.equal(s.key('PageDown'), false);
    s.dragStart(); s.dragMove(-50); s.dragEnd();
    assert.equal(s.pos, 0);
  });
  it('휠·키보드는 [0,max] 로 클램프', () => {
    const s = createScroll({ wheelStep: 26 });
    s.setView(200); s.setContent(300);
    assert.equal(s.max, 100);
    s.wheel(1); assert.equal(s.pos, 26);
    s.wheel(-1); s.wheel(-1); assert.equal(s.pos, 0);
    for (let i = 0; i < 10; i++) s.wheel(1);
    assert.equal(s.pos, 100);
    assert.equal(s.key('ArrowUp'), true); assert.equal(s.pos, 87);
    s.key('PageUp'); assert.equal(s.pos, 0);
    s.key('PageDown'); assert.equal(s.pos, 100);
    s.key('Home'); assert.equal(s.pos, 0);
    s.key('End'); assert.equal(s.pos, 100);
    assert.equal(s.key('a'), false);
  });
  it('코인을 바꾸면(reset) 맨 위로, 내용이 줄면 클램프', () => {
    const s = createScroll();
    s.setView(100); s.setContent(400);
    s.by(250); assert.equal(s.pos, 250);
    s.setContent(300); assert.equal(s.pos, 200);
    s.reset(); assert.equal(s.pos, 0);
  });
  it('드래그: 위로 끌면 pos 증가, 놓으면 약한 관성 뒤 멈춘다', () => {
    const s = createScroll();
    s.setView(100); s.setContent(1000);
    s.dragStart(); s.dragMove(-10); s.dragMove(-10);
    assert.equal(s.pos, 20);
    s.dragEnd();
    let n = 0;
    const p0 = s.pos;
    while (n++ < 100) { const before = s.pos; s.tick(); if (s.pos === before) break; }
    assert.ok(s.pos > p0 && s.pos < p0 + 60, `관성 ${s.pos - p0}`);
    const stop = s.pos; s.tick(); assert.equal(s.pos, stop);
  });
  it('끌고 있는 동안은 관성이 없고, dragStart 없는 dragMove 는 무시', () => {
    const s = createScroll();
    s.setView(100); s.setContent(1000);
    s.dragMove(-30); assert.equal(s.pos, 0);
  });
});

describe('FX66 스크롤 표시', () => {
  const bar = { x: 0, y: 10, w: 2, h: 100 };
  it('넘치지 않으면 썸 없음·힌트 없음', () => {
    assert.equal(thumbRect(bar, 200, 200, 0), null);
    assert.deepEqual(hintFlags(200, 150, 0), { up: false, down: false });
  });
  it('썸 길이는 뷰/내용 비율, 위치는 pos 비례, 트랙 안', () => {
    const top = thumbRect(bar, 100, 400, 0);
    assert.equal(top.h, 25); assert.equal(top.y, 10);
    const end = thumbRect(bar, 100, 400, 300);
    assert.equal(end.y + end.h, bar.y + bar.h);
    const mid = thumbRect(bar, 100, 400, 150);
    assert.ok(mid.y > top.y && mid.y < end.y);
    assert.ok(thumbRect(bar, 10, 100000, 0).h >= 10);
  });
  it('힌트: 맨 위는 아래만, 중간은 둘 다, 끝은 위만', () => {
    assert.deepEqual(hintFlags(100, 400, 0), { up: false, down: true });
    assert.deepEqual(hintFlags(100, 400, 100), { up: true, down: true });
    assert.deepEqual(hintFlags(100, 400, 300), { up: true, down: false });
  });
});
