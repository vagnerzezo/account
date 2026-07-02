# Account — Controle de Gastos

Sistema pessoal para registrar, consultar e excluir gastos. Você interage pelo **WhatsApp** (Evolution API) ou por uma **interface web** em Next.js. Os dados ficam no **PostgreSQL** (Neon).

## Funcionalidades

- Registro de gastos em fluxo conversacional (WhatsApp ou web)
- Compras parceladas: `01/12` cria automaticamente os lançamentos dos meses seguintes
- Consultas em linguagem natural: *"Quanto gastei no mês?"*
- Exclusão de gastos e parcelas agrupadas por `grupoId`
- API REST para criar, listar e excluir gastos
- Cartões e tags pré-definidos com opção **Outro**
- WhatsApp restrito ao número configurado em `MEU_TELEFONE`

## Stack

| Camada | Tecnologia |
|--------|------------|
| Backend | Node.js 22+, Express 5 |
| Banco | Prisma 7 + PostgreSQL (Neon) |
| WhatsApp | Evolution API (Docker) |
| Frontend | Next.js 16, React 19, Tailwind CSS 4 |
| Dev tunnel | ngrok (webhook local) |

## Início rápido

### 1. Backend

```bash
git clone <seu-repositorio>
cd accountapp
npm install
cp .env.example .env
# edite .env com suas credenciais
npx prisma migrate deploy
npm run dev
```

API em `http://localhost:3001`.

### 2. Frontend (opcional)

```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev -- --port 3040
```

Abra `http://127.0.0.1:3040`.

### 3. WhatsApp (opcional)

```bash
npm run evolution:up
npm run evolution:instance
```

Escaneie o QR Code em [http://localhost:8080/manager](http://localhost:8080/manager).

Em outro terminal, exponha o webhook:

```bash
ngrok http 3001
```

Atualize `WEBHOOK_PUBLIC_URL` no `.env` e configure:

```bash
npm run evolution:webhook
```

Envie **`novo`** no WhatsApp conectado para testar.

## Comandos npm (raiz)

| Script | Descrição |
|--------|-----------|
| `npm run dev` | API com nodemon |
| `npm start` | API em produção |
| `npm run deploy:migrate` | Aplica migrations no deploy |
| `npm run backfill:grupo-id` | Agrupa parcelas antigas sem `grupoId` |
| `npm run evolution:up` | Sobe Evolution API (Docker) |
| `npm run evolution:instance` | Cria instância WhatsApp |
| `npm run evolution:webhook` | Configura webhook na Evolution |
| `npm run evolution:prod` | Stack completa em produção (VPS) |

## Comandos do chat

Funcionam no WhatsApp e na interface web:

| Comando | Ação |
|---------|------|
| `novo` | Inicia registro de gasto |
| `listar` | Últimos 5 gastos |
| `mes` | Total do mês atual |
| `Quanto gastei no mês?` | Resumo do mês |
| `excluir gasto01` | Remove gasto (e parcelas do grupo) |
| `excluir todas gasto01` | Remove parcelas antigas sem grupo |
| `cancelar` | Cancela registro em andamento |
| `ajuda` | Lista comandos |

## API REST

| Método | Rota | Descrição |
|--------|------|-----------|
| `GET` | `/gastos` | Lista gastos |
| `POST` | `/gastos` | Cria gasto(s) |
| `DELETE` | `/gastos/:id` | Remove gasto (`?todasParcelas=true` para legado) |
| `POST` | `/chat/message` | Chat web — retorna `{ replies: string[] }` |
| `GET` | `/webhook/whatsapp` | Health check do webhook |
| `POST` | `/webhook/whatsapp` | Webhook da Evolution |

Detalhes em [docs/DOCUMENTACAO.md](./docs/DOCUMENTACAO.md).

## Estrutura do projeto

```
accountapp/
├── src/
│   ├── serve.js                 # Express — rotas HTTP
│   ├── prisma.js                # Cliente Prisma
│   └── services/
│       ├── conversation.js      # Fluxo conversacional (WhatsApp + web)
│       ├── gastoService.js      # CRUD, parcelas e grupoId
│       ├── evolution.js         # Envio de mensagens WhatsApp
│       ├── options.js           # Cartões, tags, parcelas
│       └── queryParser.js       # Consultas em linguagem natural
├── frontend/                    # Interface web (Next.js)
│   └── src/
│       ├── app/page.tsx         # Chat principal
│       ├── components/          # UI do chat
│       └── lib/                 # Parser de menus
├── prisma/
│   └── schema.prisma            # Modelo Gasto
├── scripts/
│   ├── create-evolution-instance.sh
│   ├── set-evolution-webhook.sh
│   └── backfill-grupo-id.js
├── docker-compose.yml
├── docker-compose.prod.yml
└── docs/
    ├── DOCUMENTACAO.md          # Referência completa
    ├── FRONTEND.md              # Guia do frontend
    └── DEPLOY.md                # Deploy em produção
```

## Documentação

| Documento | Conteúdo |
|-----------|----------|
| [docs/DOCUMENTACAO.md](./docs/DOCUMENTACAO.md) | Instalação, variáveis, WhatsApp, API, modelo de dados |
| [docs/FRONTEND.md](./docs/FRONTEND.md) | Interface web, componentes, variáveis |
| [docs/DEPLOY.md](./docs/DEPLOY.md) | Railway, VPS, ngrok, checklist |

## Licença

ISC
