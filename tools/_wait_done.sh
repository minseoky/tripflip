#!/bin/bash
# 인자로 준 .done 마커가 생기면 종료한다(notify_on_complete 로 보고 트리거).
cd /home/agent/work/tripflip
until [ -f ".done/$1" ]; do sleep 30; done
echo "DONE: $1"
