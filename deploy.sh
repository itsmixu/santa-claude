#!/usr/bin/env bash
# One-shot deploy of Santa Claude's Naughty List to Nevia. Run by the Chief of Staff only.
#
#   OP_ENVIRONMENT_ID=<1Password Environment ID> ./deploy.sh [computer-name]
#
# Needs: nevia CLI signed in; workspace secret OP_SERVICE_ACCOUNT_TOKEN already stored
# (op read "<ref>" | nevia secrets OP_SERVICE_ACCOUNT_TOKEN --file -). Idempotent: rerun to ship a new version.
set -euo pipefail
cd "$(dirname "$0")"

NAME="${1:-santa}"
PROJECT="${NEVIA_PROJECT:-santa-agenthon}"
LLM_PROVIDER="${LLM_PROVIDER:-anthropic}"
: "${OP_ENVIRONMENT_ID:?export OP_ENVIRONMENT_ID (the 1Password Environment ID, not a secret)}"

ENV_FLAGS=(-e "OP_SERVICE_ACCOUNT_TOKEN={{secrets.OP_SERVICE_ACCOUNT_TOKEN}}"
           -e "OP_ENVIRONMENT_ID=${OP_ENVIRONMENT_ID}"
           -e "LLM_PROVIDER=${LLM_PROVIDER}")

if ! nevia status "$NAME" >/dev/null 2>&1; then
  echo "→ creating computer $NAME in project $PROJECT"
  nevia new "$NAME" --project "$PROJECT" -p 443:8000 "${ENV_FLAGS[@]}" --wait >/dev/null
else
  echo "→ updating computer $NAME"
  nevia set "$NAME" "${ENV_FLAGS[@]}" >/dev/null
fi

ID=$(nevia --json status "$NAME" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d.get("id") or d["computer"]["id"])')

echo "→ keeping $NAME awake (sleep-on-idle off)"
curl -sSf -X PATCH "https://api.nevia.cloud/v1/computers/$ID" \
  -H "Authorization: Bearer $(nevia auth access-token)" -H "Content-Type: application/json" \
  -d '{"always_on": true}' >/dev/null

echo "→ shipping code"
# Each deploy unpacks into a new release dir and flips the ~/santa symlink; old releases stay for rollback.
REL="releases/$(date +%Y%m%d-%H%M%S)"
# Ship the committed HEAD only, so teammates' uncommitted edits in this shared folder never go out.
if [ -n "$(git status --porcelain -- app requirements.txt server)" ]; then
  echo "  note: uncommitted changes under app/, server/ or requirements.txt are NOT shipped (HEAD $(git rev-parse --short HEAD))"
fi
git archive --format=tar.gz HEAD app requirements.txt server \
  | nevia exec "$NAME" -i -- sh -c "mkdir -p \"\$HOME/$REL\" && tar xzf - -C \"\$HOME/$REL\" && ln -sfn \"\$HOME/$REL\" \"\$HOME/santa\""

echo "→ starting"
nevia exec "$NAME" -- sh -c 'sh "$HOME/santa/server/start.sh"' </dev/null

URL=$(nevia --json status "$NAME" | python3 -c 'import json,sys; d=json.load(sys.stdin); c=d.get("computer",d); print(c["url"])')
code=$(curl -s -o /dev/null -w '%{http_code}' "$URL/healthz" || true)
echo "✓ $URL  (healthz: $code)"
