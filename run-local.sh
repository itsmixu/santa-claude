#!/usr/bin/env bash
# Run locally with secrets from 1Password (also the laptop fallback for the demo).
#   OP_ENVIRONMENT_ID=<id> ./run-local.sh        real judge
#   LLM_PROVIDER=stub ./run-local.sh             no secrets needed (anonymous GitHub, rule-based letter)
set -euo pipefail
cd "$(dirname "$0")"
[ -x bin/gitleaks ] || { mkdir -p bin; curl -sSfL https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz | tar xz -C bin gitleaks; }
export GITLEAKS_BIN="$PWD/bin/gitleaks"
CMD=(uv run uvicorn app.main:app --port "${PORT:-8000}")
if [ "${LLM_PROVIDER:-}" = stub ]; then exec "${CMD[@]}"; fi
exec op run --environment "${OP_ENVIRONMENT_ID:?export OP_ENVIRONMENT_ID}" -- "${CMD[@]}"
