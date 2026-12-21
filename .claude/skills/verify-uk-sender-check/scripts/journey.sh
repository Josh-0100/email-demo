#!/usr/bin/env bash
# Usage: journey.sh [all|doctor|api|web|cli]   (default: all)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
SKILL="$ROOT/.claude/skills/verify-uk-sender-check"
STUB="$SKILL/scripts/companies-house-stub.cjs"
EVID="${FACTORY_EVIDENCE_DIR:-$ROOT/.factory/verify-evidence/$(date +%Y%m%d-%H%M%S)}"
PORT="${VERIFY_PORT:-3210}"
CODE="verify-local-code"
URL="http://localhost:$PORT"
B="${BROWSE:-$HOME/.claude/skills/gstack/browse/dist/browse}"
MODE="${1:-all}"
SERVER_PID=""

mkdir -p "$EVID"
export CH_STUB_LOG="$EVID/companies-house-calls.log"
: > "$CH_STUB_LOG"

SMOKE_CSV=$'company,email,postcode\nMatillion,test@matillion.com,M3 5GS\nPeak AI,test@peak.ai,M2 3HR\nEuropean Bakery,test@europeanbakery.co.uk,'
EXPECTED_SUMMARY="3 checked: 1 OK, 1 review, 1 need consent"

fail() { echo "FAIL: $*" | tee -a "$EVID/result.txt"; exit 1; }
pass() { echo "PASS: $*" | tee -a "$EVID/result.txt"; }

cleanup() {
  if [ -n "$SERVER_PID" ] && kill -0 "$SERVER_PID" 2>/dev/null; then
    kill "$SERVER_PID"
    wait "$SERVER_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT

launch() {
  if lsof -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
    fail "port $PORT is already in use; set VERIFY_PORT or stop that server first"
  fi
  (cd "$ROOT/web" && npx next build) > "$EVID/build.log" 2>&1 || fail "next build failed, see build.log"
  (
    cd "$ROOT/web"
    ACCESS_CODE="$CODE" COMPANIES_HOUSE_API_KEY="stub-key" NODE_OPTIONS="--require $STUB" \
      exec node node_modules/next/dist/bin/next start -p "$PORT"
  ) > "$EVID/server.log" 2>&1 &
  SERVER_PID=$!
  for _ in $(seq 1 60); do
    curl -s -o /dev/null "$URL/" && return 0
    kill -0 "$SERVER_PID" 2>/dev/null || fail "server exited during start, see server.log"
    sleep 0.5
  done
  fail "server did not answer on $URL within 30s"
}

post() {
  curl -s -o "$EVID/last-body.json" -w '%{http_code}' -X POST -H "x-access-code: $1" --data-binary "$2" "$URL/api/check"
}

doctor() {
  local owner status
  owner="$(lsof -tiTCP:"$PORT" -sTCP:LISTEN | head -1)"
  [ "$owner" = "$SERVER_PID" ] || fail "port $PORT is owned by pid $owner, not our server $SERVER_PID"
  curl -s "$URL/" | grep -q "cold email" || fail "home page does not contain the headline"
  status="$(post "" "$SMOKE_CSV")"
  [ "$status" = "401" ] || fail "API answered $status without an access code; expected 401 (old build?)"
  pass "doctor: our server on $PORT, page renders, gate is on"
}

drive_api() {
  local status rows
  status="$(post "" "$SMOKE_CSV")";            [ "$status" = 401 ] || fail "no code gave $status"
  pass "api: no access code -> 401"
  status="$(post "wrong-code" "$SMOKE_CSV")";  [ "$status" = 401 ] || fail "wrong code gave $status"
  pass "api: wrong access code -> 401"
  rows="company,email,postcode"; for i in $(seq 1 26); do rows+=$'\n'"Firm $i,a@firm$i.co.uk,"; done
  status="$(post "$CODE" "$rows")";            [ "$status" = 400 ] || fail "26 rows gave $status"
  grep -q "Too many prospects" "$EVID/last-body.json" || fail "26 rows: wrong message $(cat "$EVID/last-body.json")"
  pass "api: 26 rows -> 400 Too many prospects"
  status="$(post "$CODE" $'name,email\nAcme,a@acme.co.uk')"; [ "$status" = 400 ] || fail "no company column gave $status"
  pass "api: no company column -> 400"
  status="$(post "$CODE" "$SMOKE_CSV")";       [ "$status" = 200 ] || fail "smoke CSV gave $status"
  cp "$EVID/last-body.json" "$EVID/api-results.json"
  for v in OK_CORPORATE REVIEW NEEDS_CONSENT; do
    grep -q "\"$v\"" "$EVID/api-results.json" || fail "api results missing $v"
  done
  pass "api: smoke CSV -> 200 with one of each verdict"
}

drive_web() {
  "$B" viewport 1280x900 >/dev/null
  "$B" goto "$URL/?code=$CODE" >/dev/null
  "$B" fill "textarea" "$SMOKE_CSV" >/dev/null
  "$B" screenshot "$EVID/web-1-before-check.png" >/dev/null
  "$B" click "button" >/dev/null
  "$B" wait ".summary" >/dev/null
  local summary badges
  summary="$("$B" js "document.querySelector('.summary').textContent.trim()")"
  badges="$("$B" js "document.querySelectorAll('tbody .badge').length")"
  "$B" screenshot "$EVID/web-2-results.png" >/dev/null
  [ "$summary" = "$EXPECTED_SUMMARY" ] || fail "web summary was '$summary', expected '$EXPECTED_SUMMARY'"
  [ "$badges" = "3" ] || fail "web table shows $badges badges, expected 3"
  pass "web: Check button -> '$summary' with 3 badges"
  "$B" viewport 390x844 >/dev/null
  "$B" screenshot "$EVID/web-3-phone.png" >/dev/null
  local overflow
  overflow="$("$B" js "document.documentElement.scrollWidth > window.innerWidth")"
  "$B" viewport 1280x900 >/dev/null
  [ "$overflow" = "false" ] || fail "phone layout scrolls sideways"
  pass "web: phone layout fits 390px with no sideways scroll"
  "$B" goto "$URL/" >/dev/null
  "$B" click "button" >/dev/null
  "$B" wait ".error" >/dev/null
  "$B" screenshot "$EVID/web-4-no-code.png" >/dev/null
  "$B" js "document.querySelector('.error').textContent" | grep -q "Access code needed" || fail "no-code visit did not show the access error"
  pass "web: visit without ?code shows 'Access code needed'"
}

drive_cli() {
  printf '%s\n' "$SMOKE_CSV" > "$EVID/cli-input.csv"
  (cd "$EVID" && COMPANIES_HOUSE_API_KEY="stub-key" NODE_OPTIONS="--require $STUB" node "$ROOT/checker.js" cli-input.csv) > "$EVID/cli-output.txt" 2>&1 \
    || fail "checker.js exited non-zero, see cli-output.txt"
  [ -f "$EVID/results.csv" ] || fail "checker.js did not write results.csv"
  for v in OK_CORPORATE REVIEW NEEDS_CONSENT; do
    grep -q "$v" "$EVID/results.csv" || fail "results.csv missing $v"
  done
  pass "cli: checker.js wrote results.csv with one of each verdict"
}

check_gap() {
  local min
  min="$(awk 'NR>1 { d=$1-prev; if (min=="" || d<min) min=d } { prev=$1 } END { print (min=="" ? "n/a" : min) }' "$CH_STUB_LOG")"
  [ "$min" = "n/a" ] && return 0
  [ "$min" -ge 550 ] || fail "two Companies House calls were only ${min}ms apart"
  pass "rate limit: smallest gap between Companies House calls ${min}ms"
}

case "$MODE" in
  doctor) launch; doctor ;;
  api)    launch; doctor; drive_api; check_gap ;;
  web)    launch; doctor; drive_web; check_gap ;;
  cli)    drive_cli; check_gap ;;
  all)    launch; doctor; drive_api; drive_web; check_gap; drive_cli ;;
  *)      fail "unknown mode $MODE (use all, doctor, api, web or cli)" ;;
esac

echo "Evidence: $EVID"
