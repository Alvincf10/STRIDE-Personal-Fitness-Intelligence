#!/usr/bin/env bash
# Cron wrapper: daily Garmin sync at local midnight.
set -euo pipefail

ROOT="/root/alvin/STRIDE-Personal-Fitness-Intelligence"
LOG_DIR="${ROOT}/logs"
LOG_FILE="${LOG_DIR}/sync-daily.log"
NODE_BIN="/root/.nvm/versions/node/v26.14.0/bin"

mkdir -p "${LOG_DIR}"
cd "${ROOT}"

export PATH="${NODE_BIN}:${PATH}"

{
  echo "----- $(date -Is) -----"
  npm run sync:daily
  echo "done $(date -Is)"
} >>"${LOG_FILE}" 2>&1
