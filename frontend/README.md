# Account — Frontend

Interface web em **Next.js** para o mesmo fluxo conversacional do WhatsApp. O chat chama `POST /chat/message` no backend Express.

## Pré-requisitos

- Node.js 20+
- Backend rodando em `http://localhost:3001` (ou URL configurada)

## Rodar localmente

```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev -- --port 3040
```

Abra [http://127.0.0.1:3040](http://127.0.0.1:3040).

## Variáveis de ambiente

| Variável | Descrição | Padrão |
|----------|-----------|--------|
| `NEXT_PUBLIC_API_BASE_URL` | URL base da API | `http://localhost:3001` |

## Scripts

| Comando | Descrição |
|---------|-----------|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm run start` | Servidor de produção |
| `npm run lint` | ESLint |

## Como funciona

1. Cada navegador recebe um `sessionId` único (salvo em `localStorage`)
2. Mensagens do usuário vão para `POST /chat/message` com `{ text, sessionId }`
3. O backend reutiliza `conversation.js` — mesma lógica do WhatsApp
4. Respostas chegam como `replies[]` e são renderizadas no chat
5. Menus numerados (cartão, tag) viram botões clicáveis via `parseOptionsMenu`

## Estrutura

```
src/
├── app/
│   ├── layout.tsx          # Layout, fontes, favicon (/vz.svg)
│   ├── page.tsx            # Chat principal
│   └── globals.css
├── components/
│   ├── FormattedText.tsx   # Negrito estilo WhatsApp (*texto*)
│   ├── OptionMenuMessage.tsx
│   └── TypingIndicator.tsx
└── lib/
    └── parseOptionsMenu.ts # Detecta menus numerados nas respostas
```

Documentação completa: [../docs/FRONTEND.md](../docs/FRONTEND.md)
