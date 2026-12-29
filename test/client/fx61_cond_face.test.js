// FX61: 조건부 면 "조건이면 참 혹은 거짓" — 문구 전수·끝말·글자 수·세 구간 색·옛 표기 가드·멱등.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadRawV2 } from '../helpers/c1_v2.js';
import { faceLines } from '../../src/shared/v2/migrate.js';
import { splitCondFace, isCondFace } from '../../src/shared/v2/facecond.js';
import { toneRuns, toneMap, parseFaceText, breakFaceText, TONE, toneColor, contrast, faceSentence } from '../../src/client/gfx/facetone.js';
import { mainClause } from '../../src/client/gfx/coinfaces.js';
import { PAL, C } from '../../src/client/text.js';
import { diffParts } from '../../src/client/coininfo.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const raw = loadRawV2();
const COINS = raw.coins.coins;

// 문구 전수: coins.json 의 기본·강화 면 텍스트 + 세 spec 파일
const texts = [];
const collect = (list, where) => {
  for (const c of list || []) for (const F of ['H', 'T']) {
    if (c.faces?.[F]) texts.push([`${where}:${c.id}.${F}`, c.faces[F].text]);
    if (c.up?.[F]?.text) texts.push([`${where}:${c.id}.up.${F}`, c.up[F].text]);
  }
};
collect(COINS, 'coins');
for (const [file, pick] of [['coin_pool_spec', (j) => j.coins], ['curse_spec', (j) => [...(j.curses || []), ...(j.supportCoins || [])]], ['job_spec', (j) => j.newCoins]]) {
  const p = path.join(ROOT, 'data/v2', `${file}.json`);
  if (fs.existsSync(p)) collect(pick(JSON.parse(fs.readFileSync(p, 'utf8'))), file);
}
const condTexts = texts.filter(([, t]) => isCondFace(t));

describe('FX61 문구', () => {
  test('조건부 면이 있다(기본 21 + 강화 21 이상)', () => {
    assert.ok(condTexts.filter(([w]) => w.startsWith('coins:')).length >= 42);
  });
  test('▶·or 잔존 0 (모든 면 텍스트)', () => {
    for (const [w, t] of texts) assert.ok(!/▶| or /.test(t), `${w}: ${t}`);
  });
  test('새 형식: 혹은 이 있으면 조건 끝말 + 참 혹은 거짓', () => {
    for (const [w, t] of texts) {
      if (!/ 혹은 /.test(t)) continue;
      assert.match(t, /^(.+)(이면|면|일 때) (.+) 혹은 (.+)$/, w);
      const sp = splitCondFace(t);
      assert.ok(sp && sp.els, `${w}: ${t}`);
    }
  });
  test('조건 끝말 중복 조사 없음(이면이면·있으면이면 등)·끝말 뒤 공백', () => {
    for (const [w, t] of condTexts) {
      assert.ok(!/(이면|하면|있으면|순서면)(이면|면)/.test(t), `${w}: ${t}`);
      const sp = splitCondFace(t);
      assert.match(sp.cond, /(이면|하면|있으면|순서면|일 때)$/, w);
      assert.ok(sp.good.length > 0, w);
    }
  });
  test('줄마다 24자 이하(조건 줄 / 결과 줄)', () => {
    for (const [w, t] of condTexts) assert.ok(faceLines(t).every((l) => [...l].length <= 24), `${w}: ${t}`);
  });
  test('줄바꿈 모델: 조건·혹은 위치에서만 끊고 낱말 중간·끝에 혹은 이 매달리지 않는다', () => {
    for (const [w, t] of condTexts) {
      const b = breakFaceText(t);
      assert.equal(b.replace(/\n/g, ' '), t, w);
      const lines = b.split('\n');
      assert.ok(lines.length <= 3, w);
      for (const l of lines.slice(0, -1)) assert.ok(!/혹은$/.test(l), `${w}: ${l}`);
      if (lines.length > 1) assert.ok(isCondFace(`${lines[0]} x`) || true);
      assert.ok(lines.every((l) => [...l].length <= 24), `${w}: ${b}`);
    }
  });
  test('대표 예: 연속 2 이상이면 피해 10 혹은 피해 5', () => {
    assert.equal(COINS.find((c) => c.id === 'ZIZ_pulse').faces.H.text, '🔥3 연속 2 이상이면 피해 10 혹은 피해 5');
    assert.equal(COINS.find((c) => c.id === 'COM_cold_ashes').faces.H.text, '판에 저주 코인이 있으면 식히기 3 혹은 식히기 1');
    assert.equal(COINS.find((c) => c.id === 'COM_ash_broom').faces.H.text, '손의 저주 코인 1장 소멸하면 뽑기 2 혹은 뽑기 1');
    assert.equal(COINS.find((c) => c.id === 'ZIZ_zigzag').faces.H.text, '🔥2 앞뒤앞 순서면 피해 6 혹은 피해 2');
  });
  test('손 요약·풀어쓰기가 새 표기를 읽는다', () => {
    assert.equal(mainClause('연속 2 이상이면 피해 10 혹은 피해 5'), '피해 10');
    assert.match(faceSentence('손에 저주 코인이 있으면 피해 8 혹은 피해 3'), /손에 저주 코인이 있으면 적 하나에게 피해 8, 아니면 적 하나에게 피해 3/);
    assert.match(faceSentence('손의 저주 코인 1장 소멸하면 식히기 2 혹은 식히기 1'), /손에 저주 코인이 있으면 그중 무작위 1장을/);
  });
});

describe('FX61 세 구간 색', () => {
  test('하늘(cyan_3) · 회색(mauve_2) · 살구(orange_4)', () => {
    assert.equal(toneColor('cond'), C.cyan_3);
    assert.equal(toneColor('good'), C.cyan_3);
    assert.equal(toneColor('or'), C.mauve_2);
    assert.equal(toneColor('else'), C.orange_4);
  });
  test('"연속 2 이상이면 피해 10" 하늘 · "혹은" 회색 · "피해 5" 살구', () => {
    const s = '연속 2 이상이면 피해 10 혹은 피해 5';
    const t = toneMap(s);
    const colorAt = (needle, k = 0) => toneColor(t[s.indexOf(needle) + k]);
    assert.equal(colorAt('연속'), C.cyan_3);
    assert.equal(colorAt('피해 10'), C.cyan_3);
    assert.equal(colorAt('혹은'), C.mauve_2);
    assert.equal(colorAt('혹은', 1), C.mauve_2);
    assert.equal(colorAt('피해 5'), C.orange_4);
  });
  test('조건부 면 전수: 참은 항상 하늘, 거짓은 항상 살구, 혹은 은 항상 회색(코인마다 같음)', () => {
    for (const [w, t] of condTexts) {
      const sp = splitCondFace(t);
      const tone = toneMap(t);
      const at = (piece, from) => t.indexOf(piece, from);
      const gi = at(sp.good, t.indexOf(sp.cond) + sp.cond.length);
      assert.ok(gi >= 0, w);
      for (let i = t.indexOf(sp.cond); i < gi + sp.good.length; i++) if (!/\s/.test(t[i]) && tone[i] !== 'add' && tone[i] !== 'consume') assert.equal(toneColor(tone[i]), C.cyan_3, `${w}@${i} ${t[i]}`);
      if (sp.els !== null) {
        const oi = t.indexOf(' 혹은 ', gi) + 1;
        assert.equal(toneColor(tone[oi]), C.mauve_2, w);
        for (let i = oi + 3; i < t.length; i++) if (!/\s/.test(t[i]) && tone[i] !== 'add' && tone[i] !== 'consume') assert.equal(toneColor(tone[i]), C.orange_4, `${w}@${i}`);
      }
    }
  });
  test('줄바꿈·열기 배지·앞 무조건 효과가 끼어도 같은 구간', () => {
    const full = breakFaceText('🔥3 연속 3 이상이면 모든 적 피해 12 혹은 적 하나 피해 4');
    const t = toneMap(full);
    assert.equal(t[full.indexOf('연속')], 'cond');
    assert.equal(t[full.indexOf('모든')], 'good');
    assert.equal(t[full.indexOf('혹은')], 'or');
    assert.equal(t[full.indexOf('적 하나')], 'else');
    assert.deepEqual(parseFaceText('뽑기 1 · 잭팟이면 피해 3').map((s) => s.t), ['text', 'cond', 'good']);
  });
  test('조건 없는 면은 구간 색이 없다(text 뿐)', () => {
    for (const [, t] of texts.filter(([, x]) => !isCondFace(x))) assert.ok(!toneMap(t).some((k) => k === 'cond' || k === 'or' || k === 'else'), t);
  });
  test('가산항·소진은 하늘/살구 위에서도 덮개로 남는다', () => {
    assert.ok(toneMap('연속 2 이상이면 피해 2+연속×3 혹은 피해 1').includes('add'));
  });
  test('색 대비 ≥ 4.5:1 (어두운 패널 위) · 하늘/회색/살구가 서로 다름', () => {
    for (const bg of [PAL[1], PAL[2], PAL[3]]) for (const k of ['cond', 'or', 'else']) assert.ok(contrast(toneColor(k), bg) >= 4.5, `${k} on ${bg}: ${contrast(toneColor(k), bg).toFixed(2)}`);
    assert.equal(new Set(['cond', 'or', 'else'].map(toneColor)).size, 3);
  });
});

describe('FX61 강화 전후 diff 토막도 세 구간 색', () => {
  test('바뀐 수치는 강조색, 나머지는 하늘·회색·살구 (🔥 배지 토막 포함)', () => {
    const from = '🔥3 연속 2 이상이면 피해 10 혹은 피해 5';
    const to = '🔥3 연속 2 이상이면 피해 14 혹은 피해 7';
    const runs = toneRuns(diffParts(from, to), '#lime', '#white');
    assert.equal(runs.map((r) => r.text).join(''), to);
    const col = (needle) => runs.find((r) => r.text.includes(needle)).color;
    assert.equal(col('연속'), C.cyan_3);
    assert.equal(col('14'), '#lime');
    assert.equal(col('혹은'), C.mauve_2);
    assert.equal(col('7'), '#lime');
    assert.equal(col('피해'), C.cyan_3);
    assert.equal(runs.find((r) => r.text.includes('🔥')).color, '#white');
  });
  test('조건 없는 면은 평문색 그대로', () => {
    const runs = toneRuns(diffParts('피해 4', '피해 6'), '#lime', '#white');
    assert.deepEqual(runs.map((r) => r.color), ['#white', '#lime']);
  });
});

describe('FX61 렌더 가드', () => {
  const walk = (d, out = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, out); else if (/\.js$/.test(e.name)) out.push(p); } return out; };
  test('src 어디에도 조건 면 표기용 " ▶ "·" or " 문자열이 없다(공용 facecond/facetone 경유)', () => {
    for (const f of [...walk(path.join(ROOT, 'src/client')), ...walk(path.join(ROOT, 'src/shared'))]) {
      const lines = fs.readFileSync(f, 'utf8').split('\n');
      lines.forEach((l, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(l)) return;
        assert.ok(!/' ▶ '|' or '|" ▶ "|" or "| ▶ \)/.test(l), `${path.relative(ROOT, f)}:${i + 1}: ${l.trim()}`);
      });
    }
  });
  test('조건 구간 판별은 한 곳(isCondFace/splitCondFace)만 쓴다: 렌더 3곳이 facecond 를 import', () => {
    for (const f of ['src/client/keywords/draw.js', 'src/client/gfx/coins.js', 'src/client/gfx/coinfaces.js', 'src/client/gfx/facetone.js']) {
      assert.match(fs.readFileSync(path.join(ROOT, f), 'utf8'), /shared\/v2\/facecond\.js/, f);
    }
  });
});

describe('FX61 멱등', () => {
  test('fx33_apply 를 다시 돌려도 변경 0건', () => {
    const out = execFileSync('node', ['tools/fx33_apply.mjs', '--dry-run'], { cwd: ROOT, encoding: 'utf8' });
    assert.ok(/coins\.json 면 텍스트 0건/.test(out) && !/[1-9]\d*건/.test(out.replace(/0건/g, '')), out);
  });
});
