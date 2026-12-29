#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX48_review_findings2 ]; do sleep 30; done
MAXT=150 bash tools/run_agents.sh sonnet FX49_plan2_found_bugs >/dev/null 2>&1
