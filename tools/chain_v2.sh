#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/Q10_v2_contract_tests ]; do sleep 30; done
MAXT=400 bash tools/run_agents.sh sonnet E1_engine_v2 D1_migrate_v2 >/dev/null 2>&1
