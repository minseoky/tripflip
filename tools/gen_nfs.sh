#!/bin/sh
# rlyeh-gen PVC(NFS) 큐/결과 접근 도우미 (agent-box).  usage:
#   sh tools/gen_nfs.sh put  <local_json> [more...]   # /work/queue 에 요청 JSON 업로드(rw)
#   sh tools/gen_nfs.sh get  <dest_dir> [glob]         # /work/results 에서 결과 복사(ro)
#   sh tools/gen_nfs.sh put2 <local_json> [more...]  # /work/queue2(우선순위 큐, 워커 2)에 업로드
#   sh tools/gen_nfs.sh mvq2 <glob>                    # queue 의 파일을 queue2 로 이동(rw)
#   sh tools/gen_nfs.sh ls                              # queue/results/done/failed 개수와 status.json
#   sh tools/gen_nfs.sh clean-results                   # (rw) results 비우기
set -eu
PV=$(kubectl -n comfyui get pvc rlyeh-gen -o jsonpath='{.spec.volumeName}')
P=$(kubectl get pv "$PV" -o jsonpath='{.spec.nfs.path}')
mode="$1"; shift || true
vol() { # $1 = ro|rw
  docker volume rm -f rlyeh-gen-$1 >/dev/null 2>&1 || true
  if [ "$1" = ro ]; then O="addr=10.0.0.161,ro,nfsvers=4.1"; else O="addr=10.0.0.161,nfsvers=4.1"; fi
  docker volume create --driver local --opt type=nfs --opt o=$O --opt device=:$P rlyeh-gen-$1 >/dev/null
}
case "$mode" in
  put|put2|put3|putrd)
    QD=queue; [ "$mode" = put2 ] && QD=queue2; [ "$mode" = put3 ] && QD=queue3; [ "$mode" = putrd ] && QD=rdq
    vol rw
    ARGS=""
    for f in "$@"; do ARGS="$ARGS /in/$(basename "$f")"; done
    DIRS=""
    # 파일을 임시 디렉터리에 모아서 한 번에 마운트
    T=$(mktemp -d); for f in "$@"; do cp "$f" "$T/"; done
    # 쓰는 도중 워커가 읽지 않도록 .tmp 로 복사 후 rename
    docker run --rm -v rlyeh-gen-rw:/work -v "$T":/in:ro alpine sh -c 'mkdir -p /work/'$QD'; for f in /in/*.json; do b=$(basename $f); cp $f /work/'$QD'/$b.tmp && mv /work/'$QD'/$b.tmp /work/'$QD'/$b; done; ls /work/'$QD' | wc -l'
    rm -rf "$T"; docker volume rm rlyeh-gen-rw >/dev/null
    ;;
  get)
    DEST="$(mkdir -p "$1" && cd "$1" && pwd)"; GLOB="${2:-*}"; vol ro
    docker run --rm -v rlyeh-gen-ro:/work:ro -v "$DEST":/out alpine sh -c "mkdir -p /out; cp -n /work/results/$GLOB /out/ 2>/dev/null; chown -R 1000:1000 /out; ls /out | wc -l"
    docker volume rm rlyeh-gen-ro >/dev/null
    ;;
  getrd)
    DEST="$(mkdir -p "$1" && cd "$1" && pwd)"; GLOB="${2:-*}"; vol ro
    docker run --rm -v rlyeh-gen-ro:/work:ro -v "$DEST":/out alpine sh -c "mkdir -p /out; cp -n /work/rd_results/$GLOB /out/ 2>/dev/null; chown -R 1000:1000 /out; ls /out | wc -l"
    docker volume rm rlyeh-gen-ro >/dev/null
    ;;
  lsrd)
    vol ro
    docker run --rm -v rlyeh-gen-ro:/work:ro alpine sh -c 'for d in rdq rd_results rd_done rd_failed; do printf "%s=%s " $d $(ls /work/$d 2>/dev/null | wc -l); done; echo; cat /work/rd_status.json 2>/dev/null; echo'
    docker volume rm rlyeh-gen-ro >/dev/null
    ;;
  ls)
    vol ro
    docker run --rm -v rlyeh-gen-ro:/work:ro alpine sh -c 'for d in queue results done failed; do printf "%s=%s " $d $(ls /work/$d 2>/dev/null | wc -l); done; echo; cat /work/status.json 2>/dev/null; echo'
    docker volume rm rlyeh-gen-ro >/dev/null
    ;;
  mvq2)
    vol rw
    docker run --rm -v rlyeh-gen-rw:/work alpine sh -c "mkdir -p /work/queue2; for f in /work/queue/$1; do [ -f \"\$f\" ] && mv \"\$f\" /work/queue2/; done; ls /work/queue2 | wc -l"
    docker volume rm rlyeh-gen-rw >/dev/null
    ;;
  rmq)
    vol rw
    docker run --rm -v rlyeh-gen-rw:/work alpine sh -c "rm -f /work/queue/$1 /work/queue2/$1; ls /work/queue2 | wc -l"
    docker volume rm rlyeh-gen-rw >/dev/null
    ;;
  clean-results)
    vol rw
    docker run --rm -v rlyeh-gen-rw:/work alpine sh -c 'rm -f /work/results/* ; ls /work/results | wc -l'
    docker volume rm rlyeh-gen-rw >/dev/null
    ;;
  *) echo "usage"; exit 1;;
esac
