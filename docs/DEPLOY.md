# Deploy — Guia passo a passo

Este guia explica como colocar **tudo em produção**:

| Componente | Onde roda | Já configurado? |
|------------|-----------|-----------------|
| PostgreSQL (gastos) | **Neon** (cloud) | ✅ Sim |
| API Account (Express) | **Railway** ou **VPS** | Deploy agora |
| Evolution API (WhatsApp) | **VPS** ou **seu Mac** | Precisa ficar 24h online |
| Webhook HTTPS | URL pública da API | Automático no Railway |

---

## Opção A — Recomendada (Railway + VPS)

Melhor custo/benefício para uso pessoal:

- **Railway** → API Account (HTTPS grátis, fácil)
- **VPS barato** → Evolution API (WhatsApp precisa ficar ligado)
- **Neon** → banco (já está)

### Parte 1 — API no Railway (~10 min)

#### 1. Subir código no GitHub

```bash
cd account
git init
git add .
git commit -m "deploy inicial"
git remote add origin https://github.com/SEU_USUARIO/account.git
git push -u origin main
```

> Não commite o `.env` — ele já deve estar no `.gitignore`.

#### 2. Criar projeto no Railway

1. Acesse [https://railway.app](https://railway.app)
2. **New Project** → **Deploy from GitHub repo**
3. Selecione o repositório `account`

#### 3. Variáveis de ambiente no Railway

No painel **Variables**, adicione:

```env
DATABASE_URL=postgresql://...          # Neon (pooler)
DIRECT_DATABASE_URL=postgresql://...   # Neon (direct) — OBRIGATÓRIO no build
PORT=3001
EVOLUTION_URL=http://SEU_IP_VPS:8080   # ou URL pública da Evolution
EVOLUTION_API_KEY=account-dev-key-2026
EVOLUTION_INSTANCE=account
WEBHOOK_PUBLIC_URL=                    # preencher após gerar domínio
MEU_TELEFONE=5551994928080
```

#### 4. Comandos de build e start

Em **Settings → Deploy**:

| Campo | Valor |
|-------|-------|
| **Build Command** | `npm ci --ignore-scripts && npx prisma generate` |
| **Start Command** | `npx prisma migrate deploy && npm start` |

> **Importante:** `DATABASE_URL` e `DIRECT_DATABASE_URL` precisam estar nas Variables **antes** do deploy — o `prisma generate` usa `DIRECT_DATABASE_URL` do `prisma.config.ts`.

#### 5. Gerar domínio público

1. **Settings → Networking → Generate Domain**
2. Copie a URL, ex: `https://account-production-xxxx.up.railway.app`
3. Volte em **Variables** e atualize:

```env
WEBHOOK_PUBLIC_URL=https://account-production-xxxx.up.railway.app
```

#### 6. Testar API

```bash
curl https://account-production-xxxx.up.railway.app/gastos
curl https://account-production-xxxx.up.railway.app/webhook/whatsapp
```

---

### Parte 2 — Evolution API no VPS (~15 min)

WhatsApp **precisa** de um servidor sempre ligado. Use um VPS barato:

- [Hetzner](https://www.hetzner.com/cloud) (~€4/mês)
- [DigitalOcean](https://www.digitalocean.com/) (~$6/mês)

#### 1. Conectar no VPS

```bash
ssh root@SEU_IP_VPS
```

#### 2. Instalar Docker

```bash
curl -fsSL https://get.docker.com | sh
```

#### 3. Clonar projeto

```bash
git clone https://github.com/SEU_USUARIO/account.git
cd account
cp .env.example .env
nano .env
```

Configure no `.env` do VPS:

```env
EVOLUTION_API_KEY=account-dev-key-2026
EVOLUTION_PUBLIC_URL=http://SEU_IP:8080
```

#### 4. Subir só Evolution (sem API, se API está no Railway)

```bash
docker compose up -d
```

#### 5. Liberar porta 8080 no firewall

```bash
ufw allow 8080
ufw allow OpenSSH
ufw enable
```

#### 6. Criar instância e conectar WhatsApp

No **seu Mac** (ou no VPS):

```bash
# Aponte EVOLUTION_URL para o VPS
export EVOLUTION_URL=http://SEU_IP_VPS:8080
npm run evolution:instance
```

Abra no navegador:

```
http://SEU_IP_VPS:8080/manager
```

API Key: `account-dev-key-2026` → escaneie QR Code.

#### 7. Atualizar Railway

No Railway, atualize:

```env
EVOLUTION_URL=http://SEU_IP_VPS:8080
```

> Para produção séria, use domínio + HTTPS na Evolution (Cloudflare Tunnel ou Nginx).

#### 8. Configurar webhook

No seu Mac, com `.env` apontando para VPS e Railway:

```env
EVOLUTION_URL=http://SEU_IP_VPS:8080
WEBHOOK_PUBLIC_URL=https://account-production-xxxx.up.railway.app
```

```bash
npm run evolution:webhook
```

#### 9. Testar WhatsApp

Envie **`novo`** no WhatsApp conectado.

---

## Opção B — Tudo em um VPS

Um único servidor roda Evolution + API.

### 1. No VPS

```bash
git clone https://github.com/SEU_USUARIO/account.git
cd account
cp .env.example .env
nano .env
```

Preencha `.env` completo (Neon + MEU_TELEFONE + EVOLUTION_API_KEY).

Para webhook HTTPS você **precisa** de domínio ou Cloudflare Tunnel.

### 2. Subir tudo

```bash
npm run evolution:prod
```

Isso sobe:

- Evolution API (`8080`)
- Account API (`3001`)
- Postgres + Redis da Evolution

### 3. HTTPS com Cloudflare Tunnel (grátis)

```bash
# Instalar cloudflared
curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -o /usr/local/bin/cloudflared
chmod +x /usr/local/bin/cloudflared

cloudflared tunnel login
cloudflared tunnel create account
```

Configure rotas:

- `api.seudominio.com` → `localhost:3001`
- `evolution.seudominio.com` → `localhost:8080`

Atualize `.env`:

```env
WEBHOOK_PUBLIC_URL=https://api.seudominio.com
EVOLUTION_URL=https://evolution.seudominio.com
EVOLUTION_PUBLIC_URL=https://evolution.seudominio.com
```

Reinicie e configure webhook:

```bash
docker compose -f docker-compose.prod.yml restart
npm run evolution:webhook
```

---

## Opção C — Dev / teste rápido (Mac + ngrok)

Para testar sem VPS (PC precisa ficar ligado):

| Terminal | Comando |
|----------|---------|
| 1 | `npm run evolution:up` |
| 2 | `npm run dev` |
| 3 | `ngrok http 3001` |

```bash
# Atualizar .env com URL ngrok
npm run evolution:webhook
```

> Não é produção — ngrok muda URL e o Mac precisa ficar ligado.

---

## Checklist pós-deploy

- [ ] `curl https://SUA-API/gastos` retorna JSON
- [ ] `curl https://SUA-API/webhook/whatsapp` retorna `{"ok":true}`
- [ ] `curl -X POST https://SUA-API/chat/message -d '{"text":"ajuda"}'` retorna `replies`
- [ ] Frontend com `NEXT_PUBLIC_API_BASE_URL` apontando para a API
- [ ] Evolution `connectionState` = `"open"`
- [ ] Webhook aponta para URL correta (`npm run evolution:webhook`)
- [ ] WhatsApp responde ao comando `novo`
- [ ] `MEU_TELEFONE` correto no ambiente de produção
- [ ] `.env` **não** está no GitHub

---

## Comandos úteis em produção

```bash
# Logs API (Railway)
# Ver no dashboard Railway → Deployments → Logs

# Logs Evolution (VPS)
docker logs -f evolution-api

# Reiniciar Evolution
docker compose restart evolution-api

# Reconfigurar webhook
npm run evolution:webhook

# Migrations manual
npx prisma migrate deploy
```

---

## Resumo visual

```
                    PRODUÇÃO
┌─────────────────────────────────────────────┐
│  WhatsApp  ──►  Evolution (VPS :8080)       │
│                      │                      │
│                      │ webhook HTTPS        │
│                      ▼                      │
│              Account API (Railway :443)     │
│                      │                      │
│         ┌────────────┼────────────┐         │
│         ▼            ▼            ▼         │
│   PostgreSQL    Next.js web    /chat/msg    │
│   (Neon)        (Vercel)                    │
└─────────────────────────────────────────────┘
```

---

## Frontend (Vercel)

1. **Root Directory:** `frontend`
2. **Build:** `npm run build` (automático)
3. **Variável:** `NEXT_PUBLIC_API_BASE_URL=https://sua-api.railway.app`

Guia: [FRONTEND.md](./FRONTEND.md)

---

## Próximo passo recomendado agora

1. **Push no GitHub**
2. **Deploy no Railway** (Parte 1)
3. **VPS para Evolution** (Parte 2) — ou mantenha Evolution local temporariamente
4. **`npm run evolution:webhook`** com URL do Railway

Documentação completa: [DOCUMENTACAO.md](./DOCUMENTACAO.md)
