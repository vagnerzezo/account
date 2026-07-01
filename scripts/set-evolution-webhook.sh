#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

EVOLUTION_URL="${EVOLUTION_URL:-http://localhost:8080}"
EVOLUTION_INSTANCE="${EVOLUTION_INSTANCE:-account}"
WEBHOOK_PUBLIC_URL="${WEBHOOK_PUBLIC_URL:-}"
EVOLUTION_API_KEY="${EVOLUTION_API_KEY:-}"

if [ -z "$EVOLUTION_API_KEY" ]; then
  echo "Erro: defina EVOLUTION_API_KEY no .env"
  exit 1
fi

if [ -z "$WEBHOOK_PUBLIC_URL" ]; then
  echo "Erro: defina WEBHOOK_PUBLIC_URL no .env (URL do ngrok, sem barra no final)"
  echo "Exemplo: WEBHOOK_PUBLIC_URL=https://bottom-mustang-unsmooth.ngrok-free.dev"
  exit 1
fi

WEBHOOK_URL="${WEBHOOK_PUBLIC_URL%/}/webhook/whatsapp"

echo "Evolution: $EVOLUTION_URL"
echo "Instância: $EVOLUTION_INSTANCE"
echo "Webhook:  $WEBHOOK_URL"
echo ""

curl -sS -X POST "${EVOLUTION_URL}/webhook/set/${EVOLUTION_INSTANCE}" \
  -H "apikey: ${EVOLUTION_API_KEY}" \
  -H "Content-Type: application/json" \
  -d "{
    \"webhook\": {
      \"enabled\": true,
      \"url\": \"${WEBHOOK_URL}\",
      \"byEvents\": false,
      \"events\": [\"MESSAGES_UPSERT\"]
    }
  }" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{console.log(JSON.stringify(JSON.parse(d),null,2))}catch{console.log(d)}})"

echo ""
echo "Verificando webhook..."
curl -sS "${EVOLUTION_URL}/webhook/find/${EVOLUTION_INSTANCE}" \
  -H "apikey: ${EVOLUTION_API_KEY}" \
  | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{console.log(JSON.stringify(JSON.parse(d),null,2))}catch{console.log(d)}})"
