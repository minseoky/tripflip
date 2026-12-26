"""K6: 주머니·코인 상세·도감 씬에 코치마크 훅 적용(멱등)."""
import sys

ROOT = 'src/client/scenes/'
IMPORT = "import { startCoach } from '../tutorial/run_coach.js';\n"


def patch(name, ops):
    path = ROOT + name
    s = open(path, encoding='utf8').read()
    if 'startCoach' in s:
        print(name, '이미 적용됨')
        return
    for a, b in ops:
        if a not in s:
            print(name, '앵커 없음:', a[:70])
            sys.exit(1)
        s = s.replace(a, b, 1)
    open(path, 'w', encoding='utf8').write(s)
    print(name, '적용')


patch('pouchview.js', [
    ("import { tagLabel } from '../tags.js';\n", "import { tagLabel } from '../tags.js';\n" + IMPORT),
    ("export function createPouchViewScene(ctx) {\n", "export function createPouchViewScene(ctx) {\n  let coach = null;\n"),
    ("      recompute();\n      syncButtons();\n    },\n    update() {\n      if (!ui) return;\n      t++;\n      ui.update();", """      recompute();
      syncButtons();
      // 처음 여는 주머니(보기 모드)만 안내. 고르기(pick)·전투 더미 보기에서는 띄우지 않는다.
      coach = !spec && params.mode !== 'battle' ? startCoach(ctx, 'pouch', {
        grid: { x: GRID.x - 4, y: GRID.y - 4, w: GRID.w + 8, h: GRID.h + 8 },
        filters: { x: 24, y: 66, w: 472, h: 22 },
      }) : null;
    },
    update() {
      if (!ui) return;
      t++;
      if (coach) coach.update();
      ui.update();"""),
    ("      infoPanel(g);\n      previewPanel(g);\n    },\n    onInput(ev) {\n      if (!ui) return;\n", "      infoPanel(g);\n      previewPanel(g);\n      if (coach) coach.render(g);\n    },\n    onInput(ev) {\n      if (!ui) return;\n      if (coach && coach.onInput(ev)) return;\n"),
    ("    exit() { ui = null; },\n  };\n}", "    exit() { ui = null; coach = null; },\n  };\n}"),
])

patch('coindetail.js', [
    ("import { tagText } from '../tags.js';\n", "import { tagText } from '../tags.js';\n" + IMPORT),
    ("export function createCoinDetailScene(ctx) {\n", "export function createCoinDetailScene(ctx) {\n  let coach = null;\n"),
    ("      ctx.audio.playSfx('sfx_ui_click');\n    },\n    update() {\n      if (!ui) return;\n      t++;\n      ui.update();", """      ctx.audio.playSfx('sfx_ui_click');
      coach = startCoach(ctx, 'coinDetail', { faces: { x: 244, y: 30, w: 348, h: 240 }, coin: { x: 56, y: 30, w: 176, h: 232 } });
    },
    update() {
      if (!ui) return;
      t++;
      if (coach) coach.update();
      ui.update();"""),
    ("      ui.render(g);\n    },\n    onInput(ev) {\n      if (!ui) return;\n      if (ev.type === 'pointerdown' && ev.x >= 56", "      ui.render(g);\n      if (coach) coach.render(g);\n    },\n    onInput(ev) {\n      if (!ui) return;\n      if (coach && coach.onInput(ev)) return;\n      if (ev.type === 'pointerdown' && ev.x >= 56"),
    ("    exit() { ui = null; },\n  };\n}", "    exit() { ui = null; coach = null; },\n  };\n}"),
])

patch('codex.js', [
    ("import { drawEntryIcon,", IMPORT + "import { drawEntryIcon,"),
    ("export function createCodexScene(ctx) {\n", "export function createCodexScene(ctx) {\n  let coach = null;\n"),
    ("      ctx.audio.playSfx('sfx_ui_click');\n    },\n    update() { t++; backdrop.update();", """      ctx.audio.playSfx('sfx_ui_click');
      coach = startCoach(ctx, 'codex', { tabs: { x: 10, y: 36, w: 350, h: 24 }, grid: { x: GRID.x, y: GRID.y, w: GRID.w, h: GRID.h }, detail: { x: DET.x, y: DET.y, w: DET.w, h: DET.h } });
    },
    update() { t++; if (coach) coach.update(); backdrop.update();"""),
    ("      ui.render(g);\n    },\n    onInput(ev) {\n      if (ev.type === 'pointermove') mouse", "      ui.render(g);\n      if (coach) coach.render(g);\n    },\n    onInput(ev) {\n      if (coach && coach.onInput(ev)) return;\n      if (ev.type === 'pointermove') mouse"),
    ("    exit() {},\n  };\n}", "    exit() { coach = null; },\n  };\n}"),
])
