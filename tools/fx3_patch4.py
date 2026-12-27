p = 'src/client/gfx/coins.js'
s = open(p).read()

old = """/**
 * 코인 한 개를 그린다."""
new = """/** 희귀도 표식(DY-23): 색 링 + 모서리 점 개수(고급 1·희귀 2·저주 ×)로 색에 기대지 않고도 구분된다. basic/common 은 표식 없음. */
const MARK = { uncommon: { color: 13, pips: 1 }, rare: { color: 27, pips: 2 }, curse: { color: 9, pips: 0 } };
export function drawRarityMark(g, view, x, y, frame, scale, alpha = 1) {
  const m = MARK[view && view.rarity];
  if (!m) return;
  const f = COIN_FRAMES[frame || 0];
  if (f.side === 'edge' || f.side === 'stand') return;
  const prev = g.globalAlpha;
  g.globalAlpha = prev * alpha * 0.9;
  const ry = Math.min(15 * scale, Math.max(1, Math.round((f.faceRy || 14) * scale)) + 2 * scale);
  pxEllipse(g, x + 16 * scale, y + 16 * scale, 16 * scale - 1, ry, col(m.color));
  if (frame === 0 || frame === 6) {
    g.fillStyle = col(m.color);
    const q = Math.max(1, scale);
    for (let i = 0; i < m.pips; i++) g.fillRect(x + (2 + i * 4) * scale, y + 2 * scale, 2 * q, 2 * q);
    if (!m.pips) { // 저주: 작은 ×
      for (const [dx, dy] of [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]]) g.fillRect(x + (2 + dx) * scale, y + (2 + dy) * scale, q, q);
    }
  }
  g.globalAlpha = prev;
}

/**
 * 코인 한 개를 그린다."""
assert old in s
s = s.replace(old, new, 1)

old = """  runDrawOps(g, ops, { x, y, frame, scale, selected, dotFace: side === 'T' ? 'T' : 'H' }, { alpha: opts.alpha === undefined ? 1 : opts.alpha });
  return ops;"""
new = """  runDrawOps(g, ops, { x, y, frame, scale, selected, dotFace: side === 'T' ? 'T' : 'H' }, { alpha: opts.alpha === undefined ? 1 : opts.alpha });
  if (!spinning && opts.rarityMark !== false) drawRarityMark(g, view, x, y - (selected ? 2 : 0), frame, scale, opts.alpha === undefined ? 1 : opts.alpha);
  return ops;"""
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('ok')
