#!/usr/bin/env bash
# Minimal Memom Temp Mail API example with curl + jq.
# Get a key: sign in at https://tfm.memom.mom/ -> "My mailboxes" -> API panel.
#   export MEMOM_API_KEY=meow_xxx
#   ./curl.sh [prefix]
set -euo pipefail

API="https://tfm.memom.mom/api/v1"
: "${MEMOM_API_KEY:?set MEMOM_API_KEY to your meow_ key}"
AUTH="Authorization: Bearer ${MEMOM_API_KEY}"

# 1) Check the key and quota
curl -sS "$API/me" -H "$AUTH" | jq '{user: .user.name, quota}'

# 2) Create an inbox (prefix is optional; omit it for a random address)
BODY='{}'
if [ -n "${1:-}" ]; then BODY="{\"prefix\":\"$1\"}"; fi
ADDRESS=$(curl -sS -X POST "$API/mailboxes" -H "$AUTH" \
  -H "Content-Type: application/json" -d "$BODY" | jq -r '.mailbox.address')
echo "Inbox: $ADDRESS  (use it to sign up somewhere)"

# 3) Poll unread mail for up to 2 minutes and print the verification code
for _ in $(seq 1 24); do
  RESP=$(curl -sS "$API/mailboxes/$ADDRESS/emails?unread_only=1&limit=5" -H "$AUTH")
  if [ "$(echo "$RESP" | jq '.count')" -gt 0 ]; then
    echo "$RESP" | jq -r '.emails[0] | "From: \(.from_address)\nSubject: \(.subject)\nCode: \(.verification_code)"'
    exit 0
  fi
  sleep 5
done
echo "No mail yet."
