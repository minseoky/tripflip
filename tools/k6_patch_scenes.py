"""K6: 런 화면 씬에 코치마크 훅(import·변수·enter·update·render·onInput·exit)을 한 번에 적용한다. 멱등(이미 적용되면 건너뜀)."""
import sys

ROOT = 'src/client/scenes/'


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


IMPORT = "import { startCoach } from '../tutorial/run_coach.js';\n"

patch('reward.js', [
    ("import { splitRelicText } from '../runscreens/model.js';\n", "import { splitRelicText } from '../runscreens/model.js';\n" + IMPORT),
    ("  let leaving = false;\n\n  const run = () => ctx.state.run;", "  let leaving = false;\n  let coach = null;\n\n  const run = () => ctx.state.run;"),
    ("      refresh();\n      if (r.kind === 'boss')", """      refresh();
      coach = startCoach(ctx, 'reward', {
        coins: () => (coinPicker.active ? { x: 12, y: 112, w: 416, h: 220 } : null),
        skip: () => (skipBtn.hidden ? null : { x: 440, y: 324, w: 100, h: 28 }),
        gold: () => (goldPop ? { x: 440, y: 38, w: 192, h: 44 } : null),
        go: { x: 546, y: 324, w: 86, h: 28 },
      }, { gate: () => !pending.active && !ui.hasModal() });
      if (r.kind === 'boss')"""),
    ("      t++;\n      hud.update();\n      ui.update();\n      pending.update();", "      t++;\n      if (coach) coach.update();\n      hud.update();\n      ui.update();\n      pending.update();"),
    ("      pending.render(g);\n      void PAL;", "      pending.render(g);\n      if (coach) coach.render(g);\n      void PAL;"),
    ("      if (!ui || leaving) return;\n      if (pending.active) { pending.onInput(ev); return; }\n      if (hud.onPointer(ev)) return;\n      if (coinPicker", "      if (!ui || leaving) return;\n      if (coach && coach.onInput(ev)) return;\n      if (pending.active) { pending.onInput(ev); return; }\n      if (hud.onPointer(ev)) return;\n      if (coinPicker"),
    ("    exit() { ui = null; },\n  };\n}", "    exit() { ui = null; coach = null; },\n  };\n}"),
])

patch('shop.js', [
    ("import { splitRelicText } from '../runscreens/model.js';\n", "import { splitRelicText } from '../runscreens/model.js';\n" + IMPORT),
    ("  let ui = null;\n  let hud = null;\n  let pending = null;\n  let t = 0;", "  let ui = null;\n  let hud = null;\n  let pending = null;\n  let coach = null;\n  let t = 0;"),
    ("      speak(run().modifiers.shopDiscountPct > 0 ? 'discount' : 'greet');\n      ctx.audio.playBgm('bgm_hub', { loop: true });\n      serviceLayout();\n", """      speak(run().modifiers.shopDiscountPct > 0 ? 'discount' : 'greet');
      ctx.audio.playBgm('bgm_hub', { loop: true });
      serviceLayout();
      coach = startCoach(ctx, 'shop', {
        coins: { x: 164, y: 34, w: 366, h: 114 }, relics: { x: 534, y: 34, w: 98, h: 114 }, items: { x: 164, y: 152, w: 468, h: 54 },
        services: { x: 164, y: 208, w: 468, h: 50 }, leave: { x: 536, y: 300, w: 96, h: 40 },
      }, { gate: () => !pending.active && !ui.hasModal() });
"""),
    ("      if (!ui) return;\n      t++;\n      hud.update();", "      if (!ui) return;\n      t++;\n      if (coach) coach.update();\n      hud.update();"),
    ("      pending.render(g);\n      void dimRect;", "      pending.render(g);\n      if (coach) coach.render(g);\n      void dimRect;"),
    ("      if (!ui || leaving) return;\n      if (ev.pointerType) lastPtype = ev.pointerType;\n", "      if (!ui || leaving) return;\n      if (coach && coach.onInput(ev)) return;\n      if (ev.pointerType) lastPtype = ev.pointerType;\n"),
    ("    exit() { ui = null; },\n  };\n\n  function tips(u)", "    exit() { ui = null; coach = null; },\n  };\n\n  function tips(u)"),
])

patch('rest.js', [
    ("export function createRestScene(ctx) {\n", "export function createRestScene(ctx) {\n  let coach = null;\n"),
    ("import { drawBackground, drawPanel, drawAsset, drawIcon } from '../gfx/sprites.js';\n", "import { drawBackground, drawPanel, drawAsset, drawIcon } from '../gfx/sprites.js';\n" + IMPORT),
    ("      hud.refresh();\n      ctx.audio.playBgm('bgm_hub', { loop: true });\n    },", """      hud.refresh();
      ctx.audio.playBgm('bgm_hub', { loop: true });
      coach = startCoach(ctx, 'rest', {
        cards: { x: CARD.xs[0], y: CARD.y, w: CARD.xs[2] + CARD.w - CARD.xs[0], h: CARD.h },
        hp: { x: 4, y: 0, w: 160, h: 18 },
      }, { gate: () => !result && !ui.hasModal() });
    },"""),
    ("      if (!ui) return;\n      t++;\n      hud.update();", "      if (!ui) return;\n      t++;\n      if (coach) coach.update();\n      hud.update();"),
    ("      hud.render(g);\n      ui.render(g);\n    },\n    onInput(ev) {\n      if (!ui) return;\n      if (result)", "      hud.render(g);\n      ui.render(g);\n      if (coach) coach.render(g);\n    },\n    onInput(ev) {\n      if (!ui) return;\n      if (coach && coach.onInput(ev)) return;\n      if (result)"),
    ("    exit() { ui = null; },\n  };\n}", "    exit() { ui = null; coach = null; },\n  };\n}"),
])

patch('event.js', [
    ("export function createEventScene(ctx) {\n", "export function createEventScene(ctx) {\n  let coach = null;\n"),
    ("import { drawBackground, drawPanel, drawAsset, drawIcon } from '../gfx/sprites.js';\n", "import { drawBackground, drawPanel, drawAsset, drawIcon } from '../gfx/sprites.js';\n" + IMPORT),
    ("      ctx.audio.playBgm('bgm_hub', { loop: true });\n    },\n    onResume(res) { if (pending)", """      ctx.audio.playBgm('bgm_hub', { loop: true });
      coach = startCoach(ctx, 'event', {
        story: { x: LEFT.x, y: LEFT.y, w: RIGHT.x - LEFT.x, h: LEFT.h },
        choices: () => (chBtns.length ? { x: Math.min(...chBtns.map((b) => b.x)) - 2, y: Math.min(...chBtns.map((b) => b.y)) - 2, w: Math.max(...chBtns.map((b) => b.x + b.w)) - Math.min(...chBtns.map((b) => b.x)) + 4, h: Math.max(...chBtns.map((b) => b.y + b.h)) - Math.min(...chBtns.map((b) => b.y)) + 4 } : null),
        result: { x: RIGHT.x, y: RIGHT.y, w: RIGHT.w, h: RIGHT.h },
      }, { gate: () => phase === 'choose' && !pending.active && typed >= totalChars - 1 && !ui.hasModal() });
    },
    onResume(res) { if (pending)"""),
    ("      if (!ui) return;\n      t++;\n      hud.update();\n      ui.update();\n      pending.update();", "      if (!ui) return;\n      t++;\n      if (coach) coach.update();\n      hud.update();\n      ui.update();\n      pending.update();"),
    ("      pending.render(g);\n    },\n    onInput(ev) {\n      if (!ui) return;\n      if (pending.active)", "      pending.render(g);\n      if (coach) coach.render(g);\n    },\n    onInput(ev) {\n      if (!ui) return;\n      if (coach && coach.onInput(ev)) return;\n      if (pending.active)"),
    ("    exit() { ui = null; },\n  };\n}", "    exit() { ui = null; coach = null; },\n  };\n}"),
])
