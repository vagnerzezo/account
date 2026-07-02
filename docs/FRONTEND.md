# Frontend — Account

Guia da interface web em Next.js. O frontend é um cliente de chat que fala com o mesmo motor conversacional usado no WhatsApp.

---

## Visão geral

```
┌─────────────────┐   POST /chat/message    ┌──────────────────┐
│  Next.js :3040  │ ─────────────────────► │  Express :3001   │
│  (browser)      │ ◄───────────────────── │  conversation.js │
└─────────────────┘   { replies: [...] }  └──────────────────┘
```

Diferenças em relação ao WhatsApp:

| Aspecto | WhatsApp | Web |
|---------|----------|-----|
| Autenticação | `MEU_TELEFONE` | Sem restrição (sessão por navegador) |
| Sessão | Número de telefone | `sessionId` em `localStorage` |
| Menus | Texto numerado | Botões clicáveis |
| Envio | Evolution API | Resposta HTTP direta |

---

## Configuração

### `.env.local`

```bash
cp .env.local.example .env.local
```

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:3001
```

Em produção, aponte para a URL pública da API (ex.: Railway).

### CORS

O backend já habilita CORS em `src/serve.js`. Se o frontend estiver em outro domínio, confirme que a API responde com os headers corretos.

---

## Rodar em desenvolvimento

Dois terminais:

**Terminal 1 — backend:**

```bash
npm run dev
```

**Terminal 2 — frontend:**

```bash
cd frontend
npm run dev -- --port 3040
```

---

## API consumida

### `POST /chat/message`

**Request:**

```json
{
  "text": "novo",
  "sessionId": "web-m5abc123-xyz789"
}
```

**Response:**

```json
{
  "replies": [
    "Qual o *valor* de cada parcela?\n(ex: 150 ou 89,90)"
  ]
}
```

O `sessionId` isola o estado do fluxo (`novo`, passos pendentes, etc.) por aba/navegador.

---

## Componentes

### `page.tsx`

Orquestra o chat:

- Gera ou recupera `sessionId` do `localStorage` (chave `accountapp.chat.sessionId`)
- Envia mensagens e acumula histórico local
- Detecta menu ativo no último reply do bot
- Esconde o textarea quando há menu de opções (força clique nos botões)

### `FormattedText.tsx`

Renderiza formatação estilo WhatsApp:

- `*negrito*` → `<strong>`

### `OptionMenuMessage.tsx`

Quando a última mensagem do bot contém um menu numerado, exibe botões em vez de texto puro. Ao clicar, envia o número ou nome da opção como mensagem.

### `parseOptionsMenu.ts`

Parser que identifica menus no formato:

```
*Qual o cartão?*

1. Inter
2. Nu
...

Responda com o *número* ou *nome* da opção.
```

Retorna `{ title, options }` ou `null`.

### `TypingIndicator.tsx`

Indicador visual enquanto aguarda resposta da API.

---

## Fluxo de registro (web)

Mesma ordem do WhatsApp:

1. **Valor** — ex: `150` ou `89,90`
2. **Tag** — menu ou nome
3. **Cartão** — menu ou nome
4. **Parcela** — ex: `01/12`, `12` ou `pular`
5. **Responsável** — nome livre

Comandos como `listar`, `mes`, `ajuda` e `excluir gasto01` também funcionam.

---

## Build e deploy

```bash
cd frontend
npm run build
npm run start
```

### Vercel (recomendado para o frontend)

1. Importe o repositório
2. Defina **Root Directory** como `frontend`
3. Adicione `NEXT_PUBLIC_API_BASE_URL` apontando para a API em produção

### Checklist

- [ ] Backend acessível pela URL configurada
- [ ] `NEXT_PUBLIC_API_BASE_URL` definida no ambiente de build
- [ ] CORS liberado no backend para o domínio do frontend

---

## Personalização

| O que | Onde |
|-------|------|
| Título e favicon | `src/app/layout.tsx` |
| Mensagem de boas-vindas | `src/app/page.tsx` |
| Logo no header | `public/vz.svg` |
| Estilos globais | `src/app/globals.css` |

---

*Última atualização: julho 2026*
