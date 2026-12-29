#!/bin/bash
# UIQ7: Playwright 컨테이너에서 파이썬 실행(BASE = 8348). 기본은 root(옛 root 소유 out/ 파일 덮어쓰기용), UIQ7_USER=1 이면 내 권한.
# usage: bash tools/uiq7_py.sh <script.py> [args...]
cd /home/agent/work/tripflip
mkdir -p out/uiq7/logs
U=()
[ -n "$UIQ7_USER" ] && U=(--user "$(id -u):$(id -g)")
docker run --rm --network host "${U[@]}" -e HOME=/tmp -e BASE=http://127.0.0.1:8348 -e UIQ7_PFX="${UIQ7_PFX:-$(cat out/uiq7/.pfx 2>/dev/null || echo after)}" -v "$PWD":/w -w /w lunch-pw:1 python3 "$@"
