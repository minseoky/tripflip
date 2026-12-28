// 지도 진행 표시(FX25): 지도 오른쪽 가장자리 "층 사다리"(왼쪽은 말이 서는 자리라 겹쳤다) — 지나온 층은 흐리게, 지금 층은 노랗게 강조, 남은 층은 보라 눈금, 맨 위는 보스.
// 모델(ladderModel)은 순수 함수(단위 테스트), 그리기는 캔버스만 만진다. 눈금 y 는 지도의 층 y 와 같아서 눈금자 역할을 한다.
import { C, PAL, drawText } from '../text.js';

export const LADDER_X = 426;

/**
 * map = { rows, nodes[] }, pos = 노드 id → {x,y}, nodeId = 지금 서 있는 노드(없으면 출발 전), visited = 방문한 노드 id 들.
 * 반환 { rows: [{ row, y, state: 'done'|'current'|'next'|'boss' }], current, total, remaining, start }.
 * current = 지금 층(출발 전 0), total = 보스방 포함 층 수, remaining = 보스까지 남은 층(보스방 포함).
 */
export function ladderModel(map, pos, nodeId, visited = []) {
  const total = map.rows;
  const byId = new Map(map.nodes.map((n) => [n.id, n]));
  const cur = nodeId && byId.get(nodeId) ? byId.get(nodeId).row : 0;
  const doneRows = new Set(visited.map((id) => (byId.get(id) || {}).row).filter(Boolean));
  const ys = new Map();
  for (const n of map.nodes) {
    if (!pos[n.id]) continue;
    if (!ys.has(n.row)) ys.set(n.row, []);
    ys.get(n.row).push(pos[n.id].y);
  }
  const rows = [];
  for (let row = 1; row <= total; row++) {
    const list = ys.get(row);
    if (!list) continue;
    const y = Math.round(list.reduce((a, b) => a + b, 0) / list.length);
    const state = row === total ? 'boss' : row === cur ? 'current' : doneRows.has(row) || row < cur ? 'done' : 'next';
    rows.push({ row, y, state });
  }
  return { rows, current: cur, total, remaining: Math.max(0, total - cur) };
}

export function drawLadder(g, m, { t = 0, reduceFx = false, startY = 354 } = {}) {
  if (!m.rows.length) return;
  const x = LADDER_X;
  const top = m.rows[m.rows.length - 1].y;
  const bottom = m.rows[0].y;
  // 줄기: 지나온 구간(아래~지금)은 라임, 남은 구간은 보라 점선
  const curRow = m.rows.find((r) => r.state === 'current');
  const curY = curRow ? curRow.y : startY;
  g.fillStyle = PAL[2];
  g.fillRect(x, top, 2, bottom - top + 12);
  g.globalAlpha = 0.55;
  g.fillStyle = PAL[16];
  g.fillRect(x, curY, 2, bottom + 12 - curY);
  g.globalAlpha = 1;
  for (const r of m.rows) {
    if (r.state === 'done') {
      g.globalAlpha = 0.55;
      g.fillStyle = PAL[16];
      g.fillRect(x - 3, r.y, 8, 2);
      g.globalAlpha = 1;
    } else if (r.state === 'current') {
      const glow = reduceFx ? 1 : 0.75 + 0.25 * Math.sin(t / 14);
      g.globalAlpha = glow;
      g.fillStyle = PAL[27];
      g.fillRect(x - 9, r.y - 6, 20, 13);
      g.fillStyle = PAL[0];
      g.fillRect(x - 8, r.y - 5, 18, 11);
      g.globalAlpha = 1;
      drawText(g, String(r.row), x + 1, r.y - 4, { font: 'sm', align: 'center', color: C.yellow_4 });
    } else if (r.state === 'boss') {
      g.fillStyle = PAL[24];
      g.fillRect(x - 5, r.y - 5, 12, 12);
      g.fillStyle = PAL[0];
      g.fillRect(x - 3, r.y - 3, 8, 8);
      g.fillStyle = PAL[24];
      g.fillRect(x - 1, r.y - 1, 4, 4);
    } else {
      g.fillStyle = PAL[19];
      g.fillRect(x - 3, r.y, 8, 2);
    }
  }
  if (!curRow) { // 출발 전: 출발점 표식
    g.fillStyle = PAL[27];
    g.fillRect(x - 5, startY - 2, 12, 4);
  }
}
