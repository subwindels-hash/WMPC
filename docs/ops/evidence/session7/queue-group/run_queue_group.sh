#!/bin/bash
# Session 7: concurrent run of every DB test file that shares the notification queue.
# Disposable clone t_s5_head on 127.0.0.1:5433 (NOT the shared 5432 server).
# Credentials are read from the environment at run time and are not written to logs.
N="$1"
cd /home/user/WMPC/backend || exit 2
START=$(date +%s)
WMPC_RUN_DB_TESTS=1 DATABASE_URL="postgresql://wmpc:${WMPC_DISPOSABLE_DB_PASSWORD}@127.0.0.1:5433/t_s5_head" \
timeout 1200 npx vitest run \
  tests/notificationDiscardDb.test.ts tests/notificationQueueDeliveryRlsDb.test.ts \
  tests/payoutProtectionDb.test.ts tests/vendorPayoutEngineDb.test.ts \
  tests/vendorPayoutFundingDb.test.ts tests/vendorPayoutSandboxDemo.test.ts \
  --reporter=verbose > /tmp/pcli/s7/group7_run${N}.log 2>&1
RC=$?
END=$(date +%s)
echo "run=${N} exit=${RC} seconds=$((END-START))" >> /tmp/pcli/s7/group7_summary.txt
