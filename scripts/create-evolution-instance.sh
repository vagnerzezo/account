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
EVOLUTION_API_KEY="${EVOLUTION_API_KEY:-}"

if [ -z "$EVOLUTION_API_KEY" ]; then
  echo "Erro: defina EVOLUTION_API_KEY no .env"
  exit 1
fi

echo "Criando instância '${EVOLUTION_INSTANCE}' (se ainda não existir)..."

curl -sS -X POST "${EVOLUTION_URL}/instance/create" \
  -H "apikey: ${EVOLUTION_API_KEY}" \
  -H "Content-Type: application/json" \
  -d "{
    \"instanceName\": \"${EVOLUTION_INSTANCE}\",
    \"integration\": \"WHATSAPP-BAILEYS\",
    \"qrcode\": true
  }" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{console.log(JSON.stringify(JSON.parse(d),null,2))}catch{console.log(d)}})"

echo ""
echo "Para conectar o WhatsApp, abra o QR Code:"
echo "  ${EVOLUTION_URL}/instance/connect/${EVOLUTION_INSTANCE}"
echo ""
echo "Ou veja no manager:"
echo "  ${EVOLUTION_URL}/manager"
