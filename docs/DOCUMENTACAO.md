# Documentação — Account (Controle de Gastos)

Referência completa do projeto: instalação, configuração, WhatsApp, interface web, API, parcelas e solução de problemas.

---

## Índice

1. [Visão geral](#visão-geral)
2. [Arquitetura](#arquitetura)
3. [Pré-requisitos](#pré-requisitos)
4. [Instalação passo a passo](#instalação-passo-a-passo)
5. [Variáveis de ambiente](#variáveis-de-ambiente)
6. [Banco de dados (Prisma + Neon)](#banco-de-dados-prisma--neon)
7. [Evolution API (WhatsApp)](#evolution-api-whatsapp)
8. [Interface web (Next.js)](#interface-web-nextjs)
9. [ngrok e webhook](#ngrok-e-webhook)
10. [Comandos e fluxos conversacionais](#comandos-e-fluxos-conversacionais)
11. [Parcelas automáticas](#parcelas-automáticas)
12. [Consultas e filtros](#consultas-e-filtros)
13. [API REST](#api-rest)
14. [Modelo de dados](#modelo-de-dados)
15. [Estrutura de código](#estrutura-de-código)
16. [Deploy em produção](#deploy-em-produção)
17. [Troubleshooting](#troubleshooting)

---

## Visão geral

O **Account** é um sistema pessoal de controle de gastos. Você registra despesas pelo **WhatsApp**, pela **interface web** ou pela **API REST**. Tudo é salvo no **PostgreSQL**.

Casos de uso principais:

- Registrar uma compra no cartão em segundos pelo celular ou navegador
- Compras parceladas criam lançamentos futuros automaticamente
- Consultar quanto gastou no mês com uma pergunta simples
- Excluir gastos individuais ou todas as parcelas de um grupo
- Visualizar dados no Prisma Studio ou via API

---

## Arquitetura

```
┌─────────────┐                    ┌──────────────────┐
│  WhatsApp   │ ──► Evolution API  │  Express :3001   │
└─────────────┘    (Docker :8080)  │                  │
                                   │  /webhook/...    │
┌─────────────┐   POST /chat/msg   │  /gastos         │
│  Next.js    │ ─────────────────► │  /chat/message   │
│  :3040      │                    └────────┬─────────┘
└─────────────┘                             │ Prisma
                                            ▼
                                   ┌──────────────────┐
                                   │  PostgreSQL      │
                                   │  (Neon cloud)    │
                                   └──────────────────┘
```

### Componentes

| Componente | Porta | Função |
|------------|-------|--------|
| Express (`src/serve.js`) | 3001 | API REST + webhook + chat web |
| Next.js (`frontend/`) | 3040 | Interface de chat no navegador |
| Evolution API | 8080 | Conexão com WhatsApp |
| PostgreSQL (Neon) | 5432 | Armazena gastos |
| ngrok | — | Expõe localhost na internet (dev) |

---

## Pré-requisitos

### Software

- **Node.js** 22+ (backend) e 20+ (frontend)
- **npm** 9+
- **Docker Desktop** (para Evolution API)
- **ngrok** — `brew install ngrok` (macOS), apenas para WhatsApp em dev local

### Contas / serviços

- **Neon** ou outro PostgreSQL — [https://neon.tech](https://neon.tech)
- Número de WhatsApp para conectar na Evolution (opcional)

---

## Instalação passo a passo

### 1. Dependências Node (backend)

```bash
cd accountapp
npm install
```

O script `postinstall` roda `prisma generate` automaticamente.

### 2. Arquivo `.env`

```bash
cp .env.example .env
```

Preencha todas as variáveis (seção [Variáveis de ambiente](#variáveis-de-ambiente)).

### 3. Migrations do banco

```bash
npx prisma migrate deploy
```

Em desenvolvimento, se alterar o schema:

```bash
npx prisma migrate dev --name descricao_da_mudanca
```

### 4. Iniciar API

```bash
npm run dev
```

Deve aparecer: `Servidor rodando na porta 3001`

### 5. Frontend (opcional)

```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev -- --port 3040
```

Abra [http://127.0.0.1:3040](http://127.0.0.1:3040).

### 6. Evolution API (opcional — WhatsApp)

```bash
npm run evolution:up
npm run evolution:instance
```

Abra [http://localhost:8080/manager](http://localhost:8080/manager) e escaneie o QR Code.

### 7. ngrok e webhook (dev local)

```bash
ngrok http 3001
```

Atualize `WEBHOOK_PUBLIC_URL` no `.env` e execute:

```bash
npm run evolution:webhook
```

### 8. Testar

```bash
curl http://localhost:3001/gastos
curl -X POST http://localhost:3001/chat/message \
  -H "Content-Type: application/json" \
  -d '{"text":"ajuda","sessionId":"test"}'
```

No WhatsApp ou na web, envie: **`novo`**

---

## Variáveis de ambiente

### Backend (`.env`)

| Variável | Obrigatória | Descrição | Exemplo |
|----------|-------------|-----------|---------|
| `DATABASE_URL` | Sim | Connection string PostgreSQL (pooler) | `postgresql://user:pass@host/db?sslmode=require` |
| `DIRECT_DATABASE_URL` | Sim* | URL direta (migrations Prisma) | Mesma do Neon sem pooler |
| `PORT` | Não | Porta do Express | `3001` |
| `EVOLUTION_URL` | Sim† | URL da Evolution API | `http://localhost:8080` |
| `EVOLUTION_API_KEY` | Sim† | Chave global da Evolution | `account-dev-key-2026` |
| `EVOLUTION_INSTANCE` | Sim† | Nome da instância WhatsApp | `account` |
| `WEBHOOK_PUBLIC_URL` | Sim† | URL pública HTTPS (sem `/` no final) | `https://xxx.ngrok-free.dev` |
| `MEU_TELEFONE` | Sim† | Seu número (só dígitos, com DDI) | `5511999999999` |

\* Necessária para `prisma migrate` com Neon.  
† Obrigatórias apenas se usar WhatsApp.

### Frontend (`frontend/.env.local`)

| Variável | Descrição | Padrão |
|----------|-----------|--------|
| `NEXT_PUBLIC_API_BASE_URL` | URL da API | `http://localhost:3001` |

---

## Banco de dados (Prisma + Neon)

### Comandos úteis

```bash
npx prisma migrate deploy    # aplicar migrations
npx prisma studio            # interface visual
npm run backfill:grupo-id    # agrupar parcelas antigas
```

### IDs

| Tipo | Formato | Exemplo |
|------|---------|---------|
| Gasto | `gasto` + sequencial | `gasto01`, `gasto02` |
| Grupo de parcelas | `grp` + sequencial | `grp01`, `grp02` |

---

## Evolution API (WhatsApp)

### Scripts npm

```bash
npm run evolution:up        # docker compose up -d
npm run evolution:instance  # POST /instance/create
npm run evolution:webhook   # POST /webhook/set/{instance}
```

### Conectar WhatsApp

1. Abra [http://localhost:8080/manager](http://localhost:8080/manager)
2. API Key = valor de `EVOLUTION_API_KEY` no `.env`
3. Escaneie o QR Code no celular

Confirme conexão:

```bash
curl http://localhost:8080/instance/connectionState/account \
  -H "apikey: SUA_EVOLUTION_API_KEY"
```

Resposta esperada: `"state": "open"`

---

## Interface web (Next.js)

O frontend em `frontend/` reutiliza `conversation.js` via `POST /chat/message`.

- Cada navegador tem um `sessionId` único em `localStorage`
- Menus numerados (cartão, tag) viram botões clicáveis
- Sem restrição de telefone — qualquer visitante pode usar o chat web

Guia detalhado: [FRONTEND.md](./FRONTEND.md)

---

## ngrok e webhook

### Regra de ouro

```
ngrok http PORT  ===  PORT no .env  ===  porta do Express
```

### Atualizar webhook após reiniciar ngrok

A URL do ngrok **muda** a cada reinício (plano gratuito).

1. Copie a nova URL do terminal ngrok
2. Atualize `WEBHOOK_PUBLIC_URL` no `.env`
3. Execute: `npm run evolution:webhook`

---

## Comandos e fluxos conversacionais

Disponíveis no **WhatsApp** e na **interface web**.

### Comandos

| Comando | Descrição |
|---------|-----------|
| `novo` ou `gasto` | Inicia registro de gasto |
| `listar` | Últimos 5 gastos |
| `mes` | Resumo do mês atual |
| `Quanto gastei no mês?` | Resumo do mês (linguagem natural) |
| `Quanto gastei no mês passado?` | Resumo do mês anterior |
| `Quanto gastei em gasolina?` | Filtro por tag |
| `Quanto gastei no Nubank?` | Filtro por cartão |
| `excluir gasto01` | Remove gasto e parcelas do grupo |
| `excluir todas gasto01` | Remove parcelas antigas sem `grupoId` |
| `cancelar` | Cancela registro em andamento |
| `ajuda` | Lista comandos |

### Fluxo de registro (`novo`)

Ordem das perguntas:

1. **Valor** — valor de cada parcela (ex: `150` ou `89,90`)
2. **Tag** — menu numerado
3. **Cartão** — menu numerado
4. **Parcela** — formato `01/12` (ver seção parcelas)
5. **Responsável** — nome livre

### Cartões pré-definidos

```
1. Inter
2. Nu
3. Nu empresa
4. Bradesco
5. Sicred
6. Santander
7. Outro  → pede para digitar
```

### Tags pré-definidas

```
1. mercado
2. comida
3. gasolina
4. carro
5. farmácia
6. pix
7. Outro  → pede para digitar
```

### Segurança (WhatsApp)

Apenas o número em `MEU_TELEFONE` pode usar o bot. Outros números são ignorados. O chat web não aplica essa restrição.

---

## Parcelas automáticas

### Formato

| Entrada | Salvo como | Comportamento |
|---------|------------|---------------|
| `01/12` | 01/12 … 12/12 | Cria **12 gastos**, um por mês |
| `01/02` | 01/02, 02/02 | Cria **2 gastos** |
| `12` | 01/12 … 12/12 | Atalho para 12 parcelas |
| `pular` | 01/01 | **1 gasto** à vista |

### Valor

O valor informado é o **valor de cada parcela** (o que cai no cartão todo mês).

**Exemplo:** Notebook R$ 100/mês em 12x:

- Valor: `100`
- Parcela: `01/12`
- Resultado: 12 gastos de R$ 100,00 com o mesmo `grupoId`
- Datas: mês atual + 11 meses seguintes

### Exclusão de parcelas

- Gastos com `grupoId`: `excluir gasto01` remove **todas** as parcelas do grupo
- Gastos antigos sem `grupoId`: use `excluir todas gasto01` ou `DELETE /gastos/:id?todasParcelas=true`

---

## Consultas e filtros

### Resumo do mês

- `Quanto gastei no mês?`
- `total do mes`
- `gastos do mes`
- `mes`

### Mês passado

- `Quanto gastei no mês passado?`
- `mes passado`

### Filtros combinados

- `Quanto gastei em mercado?` — tag
- `Quanto gastei no Bradesco?` — cartão
- `Quanto gastei do zezo?` — responsável

A consulta usa o campo `data` do gasto para filtrar o período.

---

## API REST

Base URL: `http://localhost:3001`

### `GET /gastos`

Lista gastos (ordenados por `criadoEm` desc, limite interno 10 na listagem via serviço; esta rota retorna conforme `listGastos`).

```bash
curl http://localhost:3001/gastos
```

### `POST /gastos`

Cria um ou mais gastos.

| Campo | Tipo | Obrigatório | Descrição |
|-------|------|-------------|-----------|
| `valor` ou `valorTotal` | number | Sim | Valor de cada parcela |
| `cartao` | string | Sim | Nome do cartão |
| `responsavel` | string | Sim | Responsável |
| `tag` | string | Não | Tag/categoria |
| `parcela` ou `quantidadeParcelas` | string | Não | Default `01/01` |
| `data` ou `dataCompra` | ISO date | Não | Data da compra |

**Exemplo — à vista:**

```bash
curl -X POST http://localhost:3001/gastos \
  -H "Content-Type: application/json" \
  -d '{
    "valor": 89.90,
    "cartao": "Nu",
    "responsavel": "Vagner",
    "tag": "comida",
    "parcela": "01/01"
  }'
```

**Exemplo — parcelado 12x:**

```bash
curl -X POST http://localhost:3001/gastos \
  -H "Content-Type: application/json" \
  -d '{
    "valor": 100,
    "cartao": "Bradesco",
    "responsavel": "Vagner",
    "tag": "carro",
    "parcela": "01/12"
  }'
```

### `DELETE /gastos/:id`

```bash
# Remove gasto (e grupo de parcelas, se houver grupoId)
curl -X DELETE http://localhost:3001/gastos/gasto01

# Parcelas antigas sem grupoId
curl -X DELETE "http://localhost:3001/gastos/gasto01?todasParcelas=true"
```

### `POST /chat/message`

Chat web — mesma lógica do WhatsApp.

```bash
curl -X POST http://localhost:3001/chat/message \
  -H "Content-Type: application/json" \
  -d '{"text":"ajuda","sessionId":"minha-sessao"}'
```

Resposta:

```json
{
  "replies": ["*Comandos disponíveis:*\n• *novo* — registrar um gasto\n..."]
}
```

### Webhook WhatsApp

```bash
GET  /webhook/whatsapp   # health check
POST /webhook/whatsapp   # recebe eventos da Evolution
```

---

## Modelo de dados

### Tabela `Gasto`

| Campo | Tipo | Descrição |
|-------|------|-----------|
| `id` | String (PK) | Ex: `gasto01` |
| `grupoId` | String? | Agrupa parcelas (`grp01`, `grp02`…) |
| `tag` | String? | Categoria |
| `valor` | Decimal(10,2) | Valor da parcela |
| `parcela` | String | Ex: `01/12`, `01/01` |
| `data` | DateTime | Data de referência (mês da parcela) |
| `cartao` | String | Cartão utilizado |
| `responsavel` | String | Quem fez a compra |
| `criadoEm` | DateTime | Quando foi registrado |

Schema: `prisma/schema.prisma`

---

## Estrutura de código

```
src/
├── serve.js
│   └── Rotas Express (API + webhook + chat)
├── prisma.js
│   └── Cliente Prisma com adapter PG
└── services/
    ├── conversation.js   # State machine — WhatsApp e web
    ├── gastoService.js   # createGasto, parcelas, grupoId, delete
    ├── evolution.js      # sendText via Evolution API
    ├── options.js        # CARTOES, TAGS, parseParcela
    └── queryParser.js    # "Quanto gastei no mês?" → filtro

frontend/src/
├── app/page.tsx          # Chat web
├── components/           # UI
└── lib/parseOptionsMenu.ts
```

### Fluxo do webhook (WhatsApp)

1. Evolution envia `POST /webhook/whatsapp` com evento `messages.upsert`
2. `conversation.js` extrai texto da mensagem
3. Verifica autorização (`MEU_TELEFONE`)
4. Executa comando ou avança passo do registro
5. Responde via `evolution.js` → `sendText`

### Fluxo do chat web

1. Frontend envia `POST /chat/message` com `text` e `sessionId`
2. `handleUserMessage(sessionId, text)` usa a mesma state machine
3. Respostas acumuladas em `replies[]` e retornadas no JSON

---

## Deploy em produção

Guia passo a passo: [DEPLOY.md](./DEPLOY.md)

### Checklist

- [ ] API no Railway/Render/VPS com `DATABASE_URL`
- [ ] Frontend na Vercel com `NEXT_PUBLIC_API_BASE_URL`
- [ ] Evolution API em VPS (WhatsApp 24h)
- [ ] Webhook apontando para URL de produção
- [ ] `MEU_TELEFONE` configurado
- [ ] `.env` **não** commitado no Git

---

## Troubleshooting

### Frontend: "Ocorreu um erro ao falar com a API"

- Backend rodando? `curl http://localhost:3001/gastos`
- `NEXT_PUBLIC_API_BASE_URL` correto em `.env.local`?
- CORS habilitado no backend?

### ngrok: `ERR_NGROK_3200` — endpoint offline

Use a URL **atual** do terminal ngrok, não URLs antigas.

### Bot não responde no WhatsApp

1. Evolution conectada? `"state": "open"`
2. Webhook correto? `npm run evolution:webhook`
3. ngrok rodando?
4. `npm run dev` rodando?
5. Número correto em `MEU_TELEFONE`?

### Parcelas não agrupadas (dados antigos)

```bash
npm run backfill:grupo-id
```

### Prisma: não conecta ao banco

- Verifique `DATABASE_URL` no `.env`
- Neon: use `?sslmode=require`
- Teste: `npx prisma db pull`

---

## Personalização

### Alterar cartões e tags

Edite `src/services/options.js`:

```javascript
const CARTOES = ["Inter", "Nu", ...];
const TAGS = ["mercado", "comida", ...];
```

### Alterar nome da instância WhatsApp

1. Mude `EVOLUTION_INSTANCE` no `.env`
2. Rode `npm run evolution:instance`
3. Rode `npm run evolution:webhook`

---

## Referências

- [Evolution API Docs](https://doc.evolution-api.com/)
- [Prisma Docs](https://www.prisma.io/docs)
- [Neon Docs](https://neon.tech/docs)
- [Next.js Docs](https://nextjs.org/docs)

---

*Última atualização: julho 2026*
