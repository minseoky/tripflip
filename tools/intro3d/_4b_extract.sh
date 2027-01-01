#!/usr/bin/env bash
# INTRO4B 임시: 러프 mp4 → PNG 프레임 전부(out/intro4b/frames). 도커 rlyeh-ffmpeg, nice 19.
set -e
cd "$(dirname "$0")/../.."
mkdir -p out/intro4b/frames
UID_GID="$(id -u):$(id -g)"
nice -n 19 docker run --rm --cpus=2 --user "$UID_GID" -v "$PWD:/w" -w /w --entrypoint nice rlyeh-ffmpeg:latest -n 19 \
  ffmpeg -hide_banner -loglevel error -y -i out/intro3/rough_540p30.mp4 -start_number 0 out/intro4b/frames/f_%04d.png
ls out/intro4b/frames | wc -l
