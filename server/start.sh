#!/bin/sh
# Runs ON the Nevia computer. Installs pinned tools, then (re)starts the app under `op run`.
set -eu
OP_VERSION=2.43.0
GITLEAKS_VERSION=8.30.1
APP=$HOME/santa
DATA=/data/santa

: "${OP_ENVIRONMENT_ID:?set OP_ENVIRONMENT_ID on the computer}"
: "${OP_SERVICE_ACCOUNT_TOKEN:?attach OP_SERVICE_ACCOUNT_TOKEN={{secrets.OP_SERVICE_ACCOUNT_TOKEN}} to the computer}"

if [ "$(op --version 2>/dev/null)" != "$OP_VERSION" ]; then
  cd /tmp && curl -sSfL -o op.zip "https://cache.agilebits.com/dist/1P/op2/pkg/v${OP_VERSION}/op_linux_amd64_v${OP_VERSION}.zip"
  unzip -o -q op.zip op && sudo install op /usr/local/bin/op 
fi
if [ "$(gitleaks version 2>/dev/null)" != "$GITLEAKS_VERSION" ]; then
  cd /tmp && curl -sSfL "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/gitleaks_${GITLEAKS_VERSION}_linux_x64.tar.gz" | tar xz gitleaks
  sudo install gitleaks /usr/local/bin/gitleaks 
fi

sudo mkdir -p "$DATA" && sudo chown "$(id -u):$(id -g)" "$DATA"
VENV=$HOME/santa-venv
cd "$APP"
[ -x "$VENV/bin/python" ] || uv venv -q --python python3 "$VENV"
uv pip install -q --python "$VENV/bin/python" -r requirements.txt

if [ -f "$DATA/app.pid" ] && kill -0 "$(cat "$DATA/app.pid")" 2>/dev/null; then
  kill -- -"$(cat "$DATA/app.pid")" 2>/dev/null || kill "$(cat "$DATA/app.pid")"
  sleep 2
fi

# op run reads OP_SERVICE_ACCOUNT_TOKEN and injects the Environment's variables into the app only.
SANTA_DB="$DATA/santa.db" setsid nohup op run --environment "$OP_ENVIRONMENT_ID" -- \
  "$VENV/bin/uvicorn" app.main:app --host 0.0.0.0 --port 8000 --proxy-headers \
  >> "$DATA/app.log" 2>&1 < /dev/null &
echo $! > "$DATA/app.pid"

for i in $(seq 1 30); do
  if curl -sf -o /dev/null http://127.0.0.1:8000/healthz; then echo "app up (pid $(cat "$DATA/app.pid"))"; exit 0; fi
  sleep 1
done
echo "app did not come up; last log lines:" >&2
tail -20 "$DATA/app.log" >&2
exit 1
