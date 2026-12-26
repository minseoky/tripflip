// BGM 미리 렌더 계획(순수): 곡 하나를 렌더하는 데 2~5초가 걸리므로, 다음에 쓸 곡을 한 화면 앞서 렌더해 둔다.
// 원본 샘플이 곡당 ~18MB(bgm_house 는 ~67MB)라 한 번에 많이 올리지 않는다(audio.preloadBgm 이 상한을 둔다).

/** 막 → 전투 곡. 보스 전투는 최종 막이면 적응형 bgm_house. */
export function actTrack(act) { return `bgm_act${Math.min(3, Math.max(1, act | 0 || 1))}`; }
export function bossTrack(act) { return act >= 4 ? 'bgm_house' : 'bgm_boss'; }

/**
 * 장면에서 곧 쓸 곡(우선순위 순). sceneId: hub·speciesSelect·daily·runMap·shop·rest·event·reward·battle·result.
 * run: 진행 중인 런(없으면 null).
 */
export function bgmPlan(sceneId, run) {
  switch (sceneId) {
    case 'hub': case 'speciesSelect': case 'daily': return ['bgm_act1'];
    case 'runMap': case 'shop': case 'rest': case 'event': case 'reward': {
      if (!run) return [];
      const act = run.act || 1;
      const out = [];
      // 막 앞부분엔 이번 막 곡(이미 재생 중), 뒷부분(6노드 이상 방문)엔 보스곡·다음 막 곡을 앞당겨 렌더
      const late = !!(run.visitedNodes && run.visitedNodes.length >= 6);
      if (late) out.push(bossTrack(act));
      if (act < 3 && late) out.push(actTrack(act + 1));
      if (act >= 3 && act < 4 && late) out.push('bgm_house');
      out.push('bgm_victory');
      return [...new Set(out)];
    }
    case 'battle': return ['bgm_victory', 'bgm_defeat'];
    case 'result': return ['bgm_result'];
    default: return [];
  }
}
