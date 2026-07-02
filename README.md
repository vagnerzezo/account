# Account — Controle de Gastos via WhatsApp

API Node.js para registrar, consultar e acompanhar gastos pessoais, com integração **WhatsApp** via **Evolution API**. Os dados ficam no **PostgreSQL** (Neon).

## Funcionalidades

- Registrar gastos pelo WhatsApp (fluxo passo a passo)
- Compras parceladas: `01/12` cria automaticamente os lançamentos dos meses seguintes
- Consultas em linguagem natural: *"Quanto gastei no mês?"*
- API REST para criar, listar e excluir gastos
- Cartões e tags pré-definidos com opção **Outro**
- Acesso restrito ao seu número de telefone

## Stack

| Tecnologia | Uso |
|------------|-----|
| Node.js + Express | API e webhook |
| Prisma + PostgreSQL | Banco de dados (Neon) |
| Evolution API | WhatsApp (Docker) |
| ngrok | URL pública para webhook (dev) |

## Pré-requisitos

- [Node.js](https://nodejs.org/) 18+ (recomendado 20+)
- [Docker](https://www.docker.com/) e Docker Compose
- [ngrok](https://ngrok.com/) (desenvolvimento local)
- Conta [Neon](https://neon.tech/) ou outro PostgreSQL

## Início rápido

### 1. Clonar e instalar

```bash
git clone <seu-repositorio>
cd account
npm install
```

### 2. Configurar variáveis de ambiente

```bash
cp .env.example .env
```

Edite o `.env` com suas credenciais. Veja [docs/DOCUMENTACAO.md](./docs/DOCUMENTACAO.md#variáveis-de-ambiente).

### 3. Banco de dados

```bash
npx prisma migrate deploy
# ou em dev:
npx prisma migrate dev
```

### 4. Subir Evolution API (WhatsApp)

```bash
npm run evolution:up
npm run evolution:instance
```

Escaneie o QR Code em [http://localhost:8080/manager](http://localhost:8080/manager)  
API Key Global: valor de `EVOLUTION_API_KEY` no `.env`

### 5. Subir a API

```bash
npm run dev
```

Servidor em `http://localhost:3001`

### 6. Expor webhook com ngrok

Em outro terminal:

```bash
ngrok http 3001
```

Copie a URL HTTPS gerada e atualize no `.env`:

```env
WEBHOOK_PUBLIC_URL=https://sua-url.ngrok-free.dev
```

Configure o webhook na Evolution:

```bash
npm run evolution:webhook
```

### 7. Testar

- API: `curl http://localhost:3001/gastos`
- Webhook: `curl http://localhost:3001/webhook/whatsapp`
- WhatsApp: envie **`novo`** para o número conectado

## Comandos npm

| Script | Descrição |
|--------|-----------|
| `npm run dev` | Inicia API com nodemon |
| `npm run evolution:up` | Sobe Evolution API (Docker) |
| `npm run evolution:instance` | Cria instância WhatsApp |
| `npm run evolution:webhook` | Configura webhook na Evolution |

## Comandos WhatsApp

| Comando | Ação |
|---------|------|
| `novo` | Inicia registro de gasto |
| `listar` | Últimos 5 gastos |
| `mes` | Total do mês atual |
| `Quanto gastei no mês?` | Resumo do mês |
| `cancelar` | Cancela registro em andamento |
| `ajuda` | Lista comandos |

## API REST

| Método | Rota | Descrição |
|--------|------|-----------|
| `GET` | `/gastos` | Lista gastos |
| `POST` | `/gastos` | Cria gasto(s) |
| `DELETE` | `/gastos/:id` | Remove gasto |
| `GET` | `/webhook/whatsapp` | Health check webhook |
| `POST` | `/webhook/whatsapp` | Webhook Evolution |

Detalhes em [docs/DOCUMENTACAO.md](./docs/DOCUMENTACAO.md#api-rest).

## Estrutura do projeto

```
account/
├── src/
│   ├── serve.js              # Express — rotas HTTP
│   ├── prisma.js             # Cliente Prisma
│   └── services/
│       ├── conversation.js   # Fluxo WhatsApp
│       ├── gastoService.js   # CRUD e parcelas
│       ├── evolution.js      # Envio de mensagens
│       ├── options.js        # Cartões, tags, parcelas
│       └── queryParser.js    # Consultas naturais
├── prisma/
│   └── schema.prisma         # Modelo Gasto
├── scripts/
│   ├── create-evolution-instance.sh
│   └── set-evolution-webhook.sh
├── docker-compose.yml        # Evolution + Postgres + Redis
├── .env.example
└── docs/
    └── DOCUMENTACAO.md       # Documentação completa
```

## Deploy

Guia completo de deploy em produção:

**[docs/DEPLOY.md](./docs/DEPLOY.md)**

Resumo rápido:

1. **Neon** — banco já na cloud ✅
2. **Railway** — deploy da API (`git push` + variáveis de ambiente)
3. **VPS** — Evolution API (WhatsApp 24h)
4. **`npm run evolution:webhook`** — apontar para URL do Railway

## Documentação completa

Toda a documentação detalhada está em:

**[docs/DOCUMENTACAO.md](./docs/DOCUMENTACAO.md)**

Inclui:

- Arquitetura do sistema
- Fluxo WhatsApp passo a passo
- Parcelas automáticas
- Variáveis de ambiente
- Troubleshooting (ngrok, webhook, conexão)
- Modelo de dados
- Deploy em produção

## Licença

ISC
