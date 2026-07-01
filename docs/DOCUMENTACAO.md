# Documentação — Account (Controle de Gastos)

Documentação completa do projeto: instalação, configuração, WhatsApp, API, parcelas e solução de problemas.

---

## Índice

1. [Visão geral](#visão-geral)
2. [Arquitetura](#arquitetura)
3. [Pré-requisitos](#pré-requisitos)
4. [Instalação passo a passo](#instalação-passo-a-passo)
5. [Variáveis de ambiente](#variáveis-de-ambiente)
6. [Banco de dados (Prisma + Neon)](#banco-de-dados-prisma--neon)
7. [Evolution API (WhatsApp)](#evolution-api-whatsapp)
8. [ngrok e webhook](#ngrok-e-webhook)
9. [WhatsApp — comandos e fluxos](#whatsapp--comandos-e-fluxos)
10. [Parcelas automáticas](#parcelas-automáticas)
11. [Consultas e filtros](#consultas-e-filtros)
12. [API REST](#api-rest)
13. [Modelo de dados](#modelo-de-dados)
14. [Estrutura de código](#estrutura-de-código)
15. [Deploy em produção](#deploy-em-produção)
16. [Troubleshooting](#troubleshooting)

---

## Visão geral

O **Account** é um sistema pessoal de controle de gastos. Você registra despesas pelo **WhatsApp** ou pela **API REST**, e tudo é salvo no **PostgreSQL**.

Casos de uso principais:

- Registrar uma compra no cartão em segundos pelo celular
- Compras parceladas criam lançamentos futuros automaticamente
- Consultar quanto gastou no mês com uma pergunta simples
- Visualizar dados no Prisma Studio ou via API

---

## Arquitetura

```
┌─────────────┐     mensagem      ┌──────────────────┐
│  WhatsApp   │ ───────────────►  │  Evolution API   │
│  (você)     │                   │  (Docker :8080)  │
└─────────────┘                   └────────┬─────────┘
                                           │ webhook POST
                                           ▼
┌─────────────┐     túnel HTTPS   ┌──────────────────┐
│   ngrok     │ ◄───────────────  │  Express :3001   │
│  (público)  │ ───────────────►  │  /webhook/...    │
└─────────────┘                   └────────┬─────────┘
                                           │ Prisma
                                           ▼
                                  ┌──────────────────┐
                                  │  PostgreSQL      │
                                  │  (Neon cloud)    │
                                  └──────────────────┘
```

### Componentes

| Componente | Porta | Função |
|------------|-------|--------|
| Express (`src/serve.js`) | 3001 | API REST + webhook WhatsApp |
| Evolution API | 8080 | Conexão com WhatsApp |
| PostgreSQL (Neon) | 5432 | Armazena gastos |
| ngrok | — | Expõe localhost na internet (dev) |

---

## Pré-requisitos

### Software

- **Node.js** 18 ou superior
- **npm** 9+
- **Docker Desktop** (para Evolution API)
- **ngrok** — `brew install ngrok` (macOS)
- Conta gratuita em [ngrok.com](https://ngrok.com)

### Contas / serviços

- **Neon** ou outro PostgreSQL — [https://neon.tech](https://neon.tech)
- Número de WhatsApp para conectar na Evolution

---

## Instalação passo a passo

### 1. Dependências Node

```bash
cd account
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

### 4. Evolution API (Docker)

```bash
npm run evolution:up
```

Isso sobe três containers:

- `evolution-api` — API WhatsApp na porta **8080**
- `evolution-postgres` — banco interno da Evolution
- `evolution-redis` — cache da Evolution

Verifique:

```bash
docker ps
curl http://localhost:8080
```

### 5. Criar instância WhatsApp

```bash
npm run evolution:instance
```

### 6. Conectar WhatsApp (QR Code)

Abra no navegador:

- **Manager:** [http://localhost:8080/manager](http://localhost:8080/manager)
- **QR Code direto:** [http://localhost:8080/instance/connect/account](http://localhost:8080/instance/connect/account)

**API Key Global** no Manager = valor de `EVOLUTION_API_KEY` no `.env`.

No celular: WhatsApp → **Aparelhos conectados** → **Conectar aparelho** → escaneie o QR.

Confirme conexão:

```bash
curl http://localhost:8080/instance/connectionState/account \
  -H "apikey: SUA_EVOLUTION_API_KEY"
```

Resposta esperada: `"state": "open"`

### 7. Iniciar API

```bash
npm run dev
```

Deve aparecer: `Servidor rodando na porta 3001`

### 8. ngrok (URL pública)

Em **outro terminal**:

```bash
ngrok http 3001
```

Copie a URL `Forwarding`, exemplo:

```
https://bottom-mustang-unsmooth.ngrok-free.dev -> http://localhost:3001
```

Atualize o `.env`:

```env
WEBHOOK_PUBLIC_URL=https://bottom-mustang-unsmooth.ngrok-free.dev
```

> **Importante:** a porta do ngrok deve ser **igual** ao `PORT` no `.env`.

### 9. Configurar webhook

```bash
npm run evolution:webhook
```

### 10. Testar

```bash
# API local
curl http://localhost:3001/gastos

# Webhook via ngrok
curl https://SUA-URL.ngrok-free.dev/webhook/whatsapp

# WhatsApp
# Envie: novo
```

---

## Variáveis de ambiente

| Variável | Obrigatória | Descrição | Exemplo |
|----------|-------------|-----------|---------|
| `DATABASE_URL` | Sim | Connection string PostgreSQL (pooler) | `postgresql://user:pass@host/db?sslmode=require` |
| `DIRECT_DATABASE_URL` | Sim* | URL direta (migrations Prisma) | Mesma do Neon sem pooler |
| `PORT` | Não | Porta do Express | `3001` |
| `EVOLUTION_URL` | Sim | URL da Evolution API | `http://localhost:8080` |
| `EVOLUTION_API_KEY` | Sim | Chave global da Evolution | `account-dev-key-2026` |
| `EVOLUTION_INSTANCE` | Sim | Nome da instância WhatsApp | `account` |
| `WEBHOOK_PUBLIC_URL` | Sim | URL pública do ngrok (sem `/` no final) | `https://xxx.ngrok-free.dev` |
| `MEU_TELEFONE` | Sim | Seu número (só dígitos, com DDI) | `5551994928080` |

\* Necessária para `prisma migrate` com Neon.

### Chaves da Evolution — diferença

| Chave | Onde obter | Uso |
|-------|------------|-----|
| **API Key Global** (`EVOLUTION_API_KEY`) | Você define no `.env` e no Docker | Manager, scripts, envio de mensagens |
| **Hash da instância** | Retornado ao criar instância (`AA0A2D2D-...`) | Token alternativo só para aquela instância |

Para este projeto, use a **API Key Global** em todos os lugares.

---

## Banco de dados (Prisma + Neon)

### Modelo `Gasto`

Ver [Modelo de dados](#modelo-de-dados).

### Comandos úteis

```bash
# Aplicar migrations
npx prisma migrate deploy

# Interface visual
npx prisma studio

# Reset (CUIDADO — apaga dados)
npx prisma migrate reset
```

### IDs dos gastos

Gerados sequencialmente: `gasto01`, `gasto02`, `gasto03`...

---

## Evolution API (WhatsApp)

### Docker Compose

Arquivo: `docker-compose.yml`

Imagem oficial: `evoapicloud/evolution-api:v2.3.7`

### Scripts npm

```bash
npm run evolution:up        # docker compose up -d
npm run evolution:instance  # POST /instance/create
npm run evolution:webhook   # POST /webhook/set/{instance}
```

### Comandos Docker manuais

```bash
docker compose up -d          # subir
docker compose down           # parar
docker compose logs -f evolution-api   # logs
docker compose restart evolution-api   # reiniciar
```

### Reconectar WhatsApp

Se `connectionState` retornar `"connecting"` ou `"close"`:

1. Abra [http://localhost:8080/manager](http://localhost:8080/manager)
2. Escaneie o QR Code novamente
3. Confirme `"state": "open"`

---

## ngrok e webhook

### Regra de ouro

```
ngrok http PORT  ===  PORT no .env  ===  porta do Express
```

Exemplo correto:

```env
PORT=3001
```

```bash
ngrok http 3001
```

### Atualizar webhook após reiniciar ngrok

A URL do ngrok **muda** a cada reinício (plano gratuito).

1. Copie a nova URL do terminal ngrok
2. Atualize `WEBHOOK_PUBLIC_URL` no `.env`
3. Execute: `npm run evolution:webhook`

### Verificar webhook configurado

```bash
curl http://localhost:8080/webhook/find/account \
  -H "apikey: SUA_EVOLUTION_API_KEY"
```

A URL deve apontar para sua URL ngrok atual, **não** para URLs de exemplo.

---

## WhatsApp — comandos e fluxos

### Comandos disponíveis

| Comando | Descrição |
|---------|-----------|
| `novo` ou `gasto` | Inicia registro de gasto |
| `listar` | Mostra os últimos 5 gastos |
| `mes` | Resumo do mês atual |
| `Quanto gastei no mês?` | Resumo do mês (linguagem natural) |
| `Quanto gastei no mês passado?` | Resumo do mês anterior |
| `Quanto gastei em gasolina?` | Filtro por tag no mês |
| `Quanto gastei no Nubank?` | Filtro por cartão no mês |
| `cancelar` | Cancela registro em andamento |
| `ajuda` | Lista comandos |

### Fluxo de registro (`novo`)

Ordem das perguntas:

1. **Valor** — valor de cada parcela (ex: `150` ou `89,90`)
2. **Descrição** — ou `pular`
3. **Cartão** — menu numerado
4. **Parcela** — formato `01/12` (ver seção parcelas)
5. **Responsável** — nome livre
6. **Tag** — menu numerado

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

Responda com o **número** ou **nome** (ex: `2` ou `Nu`).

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

### Chat "Você" (mensagem para si mesmo)

O bot funciona no chat **"Você"** do WhatsApp. Mensagens enviadas para si mesmo são tratadas corretamente.

### Segurança

Apenas o número configurado em `MEU_TELEFONE` pode usar o bot. Outros números são ignorados.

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
- Resultado: 12 gastos de R$ 100,00
- Total: R$ 1.200,00
- Datas: mês atual + 11 meses seguintes

### Confirmação no WhatsApp

```
✅ 12 gastos criados!
Parcelas: 01/12 → 12/12

Valor/parcela: R$ 100,00
Total: R$ 1.200,00
IDs: gasto02 → gasto13
Meses: jul. de 2026 → jun. de 2027
```

---

## Consultas e filtros

### Resumo do mês

Perguntas reconhecidas:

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

Lista todos os gastos (ordenados por `criadoEm` desc, limite padrão 10 na listagem interna; esta rota retorna todos via `listGastos`).

```bash
curl http://localhost:3001/gastos
```

### `POST /gastos`

Cria um ou mais gastos.

**Campos:**

| Campo | Tipo | Obrigatório | Descrição |
|-------|------|-------------|-----------|
| `valor` ou `valorTotal` | number | Sim | Valor de cada parcela |
| `cartao` | string | Sim | Nome do cartão |
| `responsavel` | string | Sim | Responsável |
| `descricao` | string | Não | Descrição |
| `tag` | string | Não | Tag/categoria |
| `parcela` ou `quantidadeParcelas` | string | Não | Default `01/01` |
| `data` ou `dataCompra` | ISO date | Não | Data da compra |

**Exemplo — à vista:**

```bash
curl -X POST http://localhost:3001/gastos \
  -H "Content-Type: application/json" \
  -d '{
    "valor": 89.90,
    "descricao": "Uber",
    "cartao": "Nu",
    "responsavel": "Vagner",
    "tag": "transporte",
    "parcela": "01/01"
  }'
```

**Exemplo — parcelado 12x:**

```bash
curl -X POST http://localhost:3001/gastos \
  -H "Content-Type: application/json" \
  -d '{
    "valor": 100,
    "descricao": "Notebook",
    "cartao": "Bradesco",
    "responsavel": "Vagner",
    "tag": "carro",
    "parcela": "01/12"
  }'
```

Resposta com múltiplos gastos:

```json
{
  "quantidade": 12,
  "gastos": [ ... ]
}
```

### `DELETE /gastos/:id`

```bash
curl -X DELETE http://localhost:3001/gastos/gasto01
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
| `descricao` | String? | Descrição livre |
| `tag` | String? | Categoria |
| `valor` | Decimal(10,2) | Valor da parcela |
| `parcela` | String | Ex: `01/12`, `01/01` |
| `data` | DateTime | Data de referência (mês da parcela) |
| `cartao` | String | Cartão utilizado |
| `responsavel` | String | Quem fez a compra |
| `criadoEm` | DateTime | Quando foi registrado |

Schema Prisma: `prisma/schema.prisma`

---

## Estrutura de código

```
src/
├── serve.js
│   └── Rotas Express (API + webhook)
├── prisma.js
│   └── Cliente Prisma com adapter PG
└── services/
    ├── conversation.js   # State machine WhatsApp, comandos
    ├── gastoService.js   # createGasto, createGastosParcelados, consultas
    ├── evolution.js      # sendText via Evolution API
    ├── options.js        # CARTOES, TAGS, parseParcela
    └── queryParser.js    # "Quanto gastei no mês?" → filtro
```

### Fluxo do webhook

1. Evolution envia `POST /webhook/whatsapp` com evento `messages.upsert`
2. `conversation.js` extrai texto da mensagem
3. Verifica autorização (`MEU_TELEFONE`)
4. Executa comando ou avança passo do registro
5. Responde via `evolution.js` → `sendText`

---

## Deploy em produção

### Checklist

- [ ] Deploy do Express (Railway, Render, VPS)
- [ ] `DATABASE_URL` configurada no ambiente
- [ ] Domínio fixo ou ngrok pago (URL estável)
- [ ] Evolution API em VPS com Docker
- [ ] Webhook apontando para URL de produção
- [ ] `MEU_TELEFONE` configurado
- [ ] Nunca commitar `.env` no Git

### Opção recomendada (dev/pessoal)

| Serviço | Onde |
|---------|------|
| Express + webhook | Railway / Render |
| PostgreSQL | Neon (já configurado) |
| Evolution API | VPS ou máquina local sempre ligada |
| URL pública | Domínio do Railway ou ngrok pago |

### Variáveis no deploy

Configure no painel do provedor as mesmas variáveis do `.env.example`.

---

## Troubleshooting

### ngrok: `ERR_NGROK_3200` — endpoint offline

A URL do ngrok não existe ou o túnel não está rodando. Use a URL **atual** do terminal ngrok, não URLs de exemplo.

### ngrok: `502 Bad Gateway` / connection refused

**Causa:** porta errada.

```
ngrok http 3001   ← deve ser igual ao PORT no .env
npm run dev       ← Servidor rodando na mesma porta
```

### Bot não responde no WhatsApp

1. Evolution conectada? `"state": "open"`
2. Webhook URL correta? `npm run evolution:webhook`
3. ngrok rodando?
4. `npm run dev` rodando?
5. Terminal mostra `[WhatsApp] ...` ao enviar mensagem?
6. Número correto em `MEU_TELEFONE`?

### Webhook apontando para URL errada

Verifique:

```bash
curl http://localhost:8080/webhook/find/account -H "apikey: SUA_KEY"
```

Se a URL estiver errada, atualize `WEBHOOK_PUBLIC_URL` e rode `npm run evolution:webhook`.

### Evolution container reiniciando

```bash
docker logs evolution-api
```

Versão 2.3.7 exige Postgres + Redis (já configurados no `docker-compose.yml`).

### Prisma: não conecta ao banco

- Verifique `DATABASE_URL` no `.env`
- Neon: use URL com `?sslmode=require`
- Teste: `npx prisma db pull`

### Parcelas não criadas

- Parcela deve ser `01/12` (com barra), não só `12` sem contexto
- `01/01` cria apenas 1 registro (à vista)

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
- [ngrok Docs](https://ngrok.com/docs)

---

*Última atualização: julho 2026*
