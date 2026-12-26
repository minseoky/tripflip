#!/bin/bash
cd /home/agent/work/tripflip
bash tools/run_agents.sh opus Q1 Q2 Q3 Q4 Q5 Q6
git add -A; git commit -q -m "test: TDD 선작성 — shared·server·client 테스트(opus)"; 
# S1,S2,S5 병렬 -> S3 -> S4
bash tools/run_agents.sh sonnet S1 S2 S5
bash tools/run_agents.sh sonnet S3
bash tools/run_agents.sh sonnet S4
git add -A; git commit -q -m "feat(shared): 엔진 구현(rng·content·toss·dsl·battle·run 등)·서버·클라이언트 순수 모듈"; echo chain-done > .done/chain_tests
