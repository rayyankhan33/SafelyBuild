#!/usr/bin/env bash
# TC-DOCKER: automated container test (docs/test-plan.md, docs/docker.md).
# Builds and starts the compose stack in a separate compose project (so it never touches your own
# "safelybuild" data), checks every health check, builds the demo data through the real pipeline,
# runs the end-to-end browser tests against the web container, checks that data survives a restart,
# then removes the containers and volumes.
#
#   npm run test:docker                 # or: bash scripts/docker-smoke.sh
#   KEEP=1 npm run test:docker          # leave the stack running afterwards
#   SKIP_E2E=1 npm run test:docker      # containers only, no browser tests
#
# Needs Docker with the Compose plugin, curl, and (for the browser tests) Node with
# "npx playwright install chromium" done once.
set -euo pipefail
cd "$(dirname "$0")/.."

PROJECT="${COMPOSE_PROJECT:-safelybuild-smoke}"
PORT="${WEB_PORT:-18080}"
ENVFILE="$(mktemp)"
trap 'rm -f "$ENVFILE"' EXIT
{
  echo "JWT_SECRET=smoke-$(date +%s)-$RANDOM$RANDOM"
  echo "WEB_PORT=$PORT"
  echo "POSTGRES_PASSWORD=smoke-pw"
  echo "API_PORT=${API_PORT:-14000}"
} > "$ENVFILE"
C=(docker compose -p "$PROJECT" --env-file "$ENVFILE")
BASE="http://localhost:$PORT"
pass=0; fail=0
check() { # name, command...
  local name="$1"; shift
  if "$@" >/dev/null 2>&1; then echo "  PASS  $name"; pass=$((pass+1)); else echo "  FAIL  $name"; fail=$((fail+1)); fi
}
cleanup() {
  if [ "${KEEP:-0}" = "1" ]; then echo "Stack left running at $BASE (project $PROJECT)."; else "${C[@]}" --profile demo down -v --remove-orphans >/dev/null 2>&1 || true; fi
  rm -f "$ENVFILE"
}
trap cleanup EXIT

echo "== build and start ($PROJECT, web on $BASE)"
"${C[@]}" up -d --build --wait --wait-timeout 300

echo "== health"
for s in db inference api web; do
  check "container $s healthy" bash -c "[ \"\$(docker inspect -f '{{.State.Health.Status}}' \$(${C[*]} ps -q $s))\" = healthy ]"
done
check "API health through nginx reports database and inference" bash -c "curl -fsS $BASE/api/health | grep -q '\"database\":true' && curl -fsS $BASE/api/health | grep -q '\"ok\":true'"
check "main inference service has demo frames switched off" bash -c "curl -fsS $BASE/api/health | grep -q '\"demo_frames\":false'"
check "web app served (index.html)" bash -c "curl -fsS $BASE/ | grep -q '<div id=\"root\">'"
check "single-page routes fall back to index.html" bash -c "curl -fsS $BASE/p/some/deep/route | grep -q '<div id=\"root\">'"
check "API refuses an unauthenticated request" bash -c "[ \"\$(curl -s -o /dev/null -w '%{http_code}' $BASE/api/projects)\" = 401 ]"
check "database port is not published" bash -c "[ -z \"\$(${C[*]} port db 5432 | grep -v '^:0$')\" ]"
check "inference port is not published" bash -c "[ -z \"\$(${C[*]} port inference 8000 | grep -v '^:0$')\" ]"
check "containers run as non-root (api, inference)" bash -c "[ \"\$(${C[*]} exec -T api id -u)\" != 0 ] && [ \"\$(${C[*]} exec -T inference id -u)\" != 0 ]"

echo "== demo data through the real pipeline"
"${C[@]}" --profile demo run --rm seed | tail -3
"${C[@]}" --profile demo stop inference-demo >/dev/null 2>&1
LOGIN='{"email":"investor@demo.safelybuild.test","password":"SafelyBuild-Demo-1"}'
token() { curl -fsS -X POST "$BASE/api/auth/login" -H 'content-type: application/json' -d "$LOGIN" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p'; }
check "demo investor signs in through nginx" bash -c "[ -n \"\$(curl -fsS -X POST $BASE/api/auth/login -H 'content-type: application/json' -d '$LOGIN')\" ]"
TOKEN="$(token)"
check "unknown API route returns 404 to a signed-in user" bash -c "[ \"\$(curl -s -o /dev/null -w '%{http_code}' $BASE/api/no-such-route -H 'authorization: Bearer $TOKEN')\" = 404 ]"
check "demo project listed for the investor" bash -c "curl -fsS $BASE/api/projects -H 'authorization: Bearer $TOKEN' | grep -q 'Margalla Heights'"
check "270 frames stored on the frames volume" bash -c "[ \"\$(${C[*]} exec -T api sh -c 'find /data -type f | wc -l' | tr -d '[:space:]')\" -ge 270 ]"

if [ "${SKIP_E2E:-0}" != "1" ]; then
  echo "== end-to-end browser tests against the web container"
  if E2E_BASE_URL="$BASE" npx playwright test -c e2e; then echo "  PASS  e2e suite"; pass=$((pass+1)); else echo "  FAIL  e2e suite"; fail=$((fail+1)); fi
fi

echo "== data survives down/up"
"${C[@]}" down >/dev/null 2>&1
"${C[@]}" up -d --wait --wait-timeout 300 >/dev/null 2>&1
TOKEN="$(token)"
check "demo project still there after restart" bash -c "curl -fsS $BASE/api/projects -H 'authorization: Bearer $TOKEN' | grep -q 'Margalla Heights'"

echo "== result: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
