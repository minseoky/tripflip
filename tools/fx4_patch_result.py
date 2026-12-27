#!/usr/bin/env python3
"""FX4: result.js 에 엔딩 컷(승리)·사망 카드(패배)를 건다. 각 치환은 정확히 한 번만 일치해야 한다."""
import os

P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'client', 'scenes', 'result.js')
s = open(P, encoding='utf8').read()


def sub(old, new):
    global s
    assert s.count(old) == 1, (s.count(old), old[:60])
    s = s.replace(old, new)


sub("import { buildUnlockCards, cardIcon } from '../meta/unlockcards.js';\n",
    "import { buildUnlockCards, cardIcon } from '../meta/unlockcards.js';\nimport { endingBeats, deathCard, CUT_END } from '../story.js';\n")
sub("const CARD = { x: 104, y: 283, w: 128, h: 34, gap: 4, per: 4 };\n",
    "const CARD = { x: 104, y: 283, w: 128, h: 34, gap: 4, per: 4 };\nconst DEATH_CARD_TICKS = 190; // 사망 카드(종족·보스 한마디)를 점수표 앞에 보여 주는 시간(탭하면 건너뜀)\n")
sub("  let btnAgain = null;\n",
    "  let btnAgain = null;\n  let death = null; // 사망 카드 { who, lines } (패배일 때)\n  let cardT = 0; // 사망 카드 표시 틱(점수 타임라인 t 는 그동안 멈춘다)\n  let pendingShow = false; // 엔딩 컷이 끝나면 승리 연출을 시작한다\n")

# 승리/패배 연출 시작을 함수로 분리
old_block = s[s.index("      if (victory()) {\n        ctx.audio.playBgm('bgm_victory'"):s.index("      ui.button({ x: 12, y: 328, w: 112, h: 28, label: '로비로'")]
new_block = """      death = null;
      cardT = 0;
      pendingShow = false;
      const memo = ctx.storyMemo || null;
      ctx.storyMemo = null;
      if (!victory()) death = deathCard(ctx.raw && ctx.raw.flavor, ctx.raw && ctx.raw.bosses && ctx.raw.bosses.bosses, { speciesId: summary.speciesId, act: summary.act, seed: summary.score.total + summary.floors }, memo);
      const beats = victory() && !p.summary ? endingBeats(ctx.raw && ctx.raw.flavor, { speciesId: summary.speciesId, dose: summary.dose }) : [];
      if (beats.length) {
        pendingShow = true;
        ctx.scenes.push('cutscene', {
          kind: 'ending', seenKey: CUT_END, species: { name: species.name, portrait: species.portrait },
          scenes: beats.map((b) => ({ kind: b.kind, title: b.title, lines: [b.text] })),
          onDone: () => ctx.scenes.pop(),
        });
      } else startShow();
"""
s = s.replace(old_block, new_block)

# startShow: 기존 블록 본문
show_body = old_block.replace("\n      ", "\n    ").replace("      if (victory()) {", "    if (victory()) {", 1)
sub("  function skip() {\n",
    "  /** 승리/패배 연출(음악·버스트) 시작. 승리는 엔딩 컷이 끝난 뒤 불린다. */\n  function startShow() {\n" + show_body.rstrip() + "\n    ctx.tweens.wait(ROWS_DONE + TOTAL_FRAMES + 8, reveal);\n  }\n\n  function skip() {\n")
# enter 끝의 reveal 예약은 startShow 로 옮겼다
sub("      ctx.tweens.wait(ROWS_DONE + TOTAL_FRAMES + 8, reveal);\n    },\n    update() {", "    },\n    update() {")

# update: 사망 카드 동안 t 정지
sub("    update() {\n      if (!summary) return;\n      t++;\n",
    "    update() {\n      if (!summary) return;\n      if (pendingShow) return; // 엔딩 컷이 위에서 도는 동안\n      if (death && t >= 6 && cardT < DEATH_CARD_TICKS) cardT++; else t++;\n")

# render: 사망 카드
sub("      ui.render(g);\n      if (t < ROWS_DONE + TOTAL_FRAMES) drawText(g, '눌러서 건너뛰기'",
    "      if (death && t >= 6 && cardT < DEATH_CARD_TICKS) drawDeathCard(g);\n      ui.render(g);\n      if (t < ROWS_DONE + TOTAL_FRAMES && !(death && t >= 6 && cardT < DEATH_CARD_TICKS)) drawText(g, '눌러서 건너뛰기'")

sub("  return {\n    enter(_c, params) {",
    """  /** 사망 카드: 쓰러뜨린 쪽의 한마디 + 종족의 "다음 생에" 한 줄. 페이드만(흔들림·점멸 없음). */
  function drawDeathCard(g) {
    const a = Math.min(1, cardT / 14) * Math.min(1, (DEATH_CARD_TICKS - cardT) / 14);
    g.globalAlpha = 0.9 * a;
    g.fillStyle = PAL[0];
    g.fillRect(0, 56, 640, 190);
    g.globalAlpha = a;
    drawPanel(g, 'ui_frame_dark', 70, 76, 500, 150);
    let y = 90;
    if (death.who) { drawText(g, death.who, 320, y, { font: 'sm', align: 'center', color: C.yellow_3, shadow: true }); y += 16; }
    const l1 = wrapText(death.lines[0] || '', 450, 'md');
    drawText(g, l1.join('\\n'), 320, y + Math.round((1 - a) * 3), { font: 'md', align: 'center', color: C.white, shadow: true, lineHeight: 15 });
    y += l1.length * 15 + 14;
    if (death.lines[1]) {
      g.fillStyle = PAL[3];
      g.fillRect(280, y - 8, 80, 1);
      const l2 = wrapText(death.lines[1], 450, 'sm');
      drawText(g, l2.join('\\n'), 320, y, { font: 'sm', align: 'center', color: C.mauve_2, shadow: true, lineHeight: 12 });
    }
    drawText(g, '탭하면 점수표', 320, 210, { font: 'sm', align: 'center', color: C.violet_4 });
    g.globalAlpha = 1;
  }

  return {
    enter(_c, params) {""")

# 입력: 카드 동안 탭/Enter/Esc 는 카드만 닫는다
sub("    onInput(ev) {\n      if (!summary) return;\n",
    "    onInput(ev) {\n      if (!summary) return;\n      if (pendingShow) return;\n      if (death && t >= 6 && cardT < DEATH_CARD_TICKS) {\n        if (ev.type === 'pointerdown' || (ev.type === 'keydown' && (ev.key === ' ' || ev.key === 'Enter' || ev.key === 'Escape'))) cardT = DEATH_CARD_TICKS;\n        return;\n      }\n")

sub("    onResume() {},", "    onResume() { if (pendingShow) { pendingShow = false; startShow(); } },")

sub("import { drawText, drawTextScaled, PAL, C } from '../text.js';", "import { drawText, drawTextScaled, wrapText, PAL, C } from '../text.js';")
open(P, 'w', encoding='utf8').write(s)
print('ok')
