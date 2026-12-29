#!/bin/bash
# BAL10: 전략 덱 측정(BAL9 s3 와 같은 덱·시드 8000~, 정책 d). 사용: tools/bot/bal10_s3.sh <출력 디렉터리>
cd "$(dirname "$0")/../.." || exit 1
export OUT=$1 W=3 SEEDS=${SEEDS:-30}
renice +12 $$ > /dev/null 2>&1
bash tools/bot/bal9_s3.sh
