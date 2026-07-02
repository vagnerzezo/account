const { createGastosParcelados, listGastos, listGastosByPeriod, deleteGasto, formatGasto, formatCurrency } = require("./gastoService");
const { parseQuery } = require("./queryParser");
const {
    CARTOES,
    TAGS,
    formatOptionsMenu,
    resolveOption,
    isOutro,
    parseParcela,
} = require("./options");
const { sendText, isSentByBot } = require("./evolution");

const STEPS = ["valor", "tag", "cartao", "parcela", "responsavel"];

const QUESTIONS = {
    valor: "Qual o *valor* de cada parcela?\n(ex: 150 ou 89,90)",
    tag: formatOptionsMenu("*Qual a tag?*", TAGS),
    cartao: formatOptionsMenu("*Qual o cartão?*", CARTOES),
    parcela: "Qual a *parcela*?\n(ex: *01/12*, *01/02* ou *12* — cria os meses seguintes automaticamente)",
    responsavel: "Quem é o *responsável*?",
};

const sessions = new Map();

function createContext(userId) {
    return { userId, replies: [] };
}

function reply(ctx, text) {
    ctx.replies.push(text);
}

function normalizePhone(value) {
    return String(value || "").replace(/\D/g, "");
}

function phoneFromJid(remoteJid) {
    return normalizePhone(String(remoteJid || "").split("@")[0]);
}

function isAuthorized(userId) {
    const allowed = normalizePhone(process.env.MEU_TELEFONE);
    if (!allowed) return true;
    return userId === allowed || userId.endsWith(allowed) || allowed.endsWith(userId);
}

function parseValor(text) {
    const raw = String(text || "").trim().replace(",", ".");
    const valor = Number(raw);
    if (!Number.isFinite(valor) || valor <= 0) return null;
    return valor;
}

function getSession(userId) {
    return sessions.get(userId);
}

function clearSession(userId) {
    sessions.delete(userId);
}

function startSession(userId) {
    sessions.set(userId, { step: 0, dados: {}, awaitingCustom: null });
}

function askCurrentStep(ctx) {
    const session = getSession(ctx.userId);
    if (!session) return;

    const stepName = STEPS[session.step];
    reply(ctx, QUESTIONS[stepName]);
}

function askCustomOption(ctx, tipo) {
    const label = tipo === "cartao" ? "cartão" : "tag";
    reply(ctx, `Digite o nome da ${label}:`);
}

function sendHelp(ctx) {
    reply(
        ctx,
        [
            "*Comandos disponíveis:*",
            "• *novo* — registrar um gasto",
            "• *listar* — últimos gastos",
            "• *mes* — total gasto no mês atual",
            "• *Quanto gastei no mês?* — resumo do mês",
            "• *Quanto gastei em alimentação?* — filtro por tag",
            "• *excluir gasto01* — remove o gasto (e todas as parcelas, se parcelado)",
            "• *excluir todas gasto01* — remove parcelas antigas sem grupo",
            "• *cancelar* — cancelar registro em andamento",
            "• *ajuda* — ver esta mensagem",
        ].join("\n")
    );
}

async function sendPeriodReport(ctx, filters = {}) {
    const { gastos, total, label } = await listGastosByPeriod(filters);

    const filtros = [];
    if (filters.tag) filtros.push(`tag: ${filters.tag}`);
    if (filters.cartao) filtros.push(`cartão: ${filters.cartao}`);
    if (filters.responsavel) filtros.push(`responsável: ${filters.responsavel}`);

    const titulo = filtros.length
        ? `📊 *Gastos de ${label}* (${filtros.join(", ")})`
        : `📊 *Gastos de ${label}*`;

    if (gastos.length === 0) {
        reply(ctx, `${titulo}\n\nNenhum gasto encontrado neste período.`);
        return;
    }

    const linhas = gastos.map((gasto, index) => `${index + 1}. ${formatGasto(gasto)}`);
    const limite = 15;
    const extras = gastos.length > limite ? `\n\n... e mais ${gastos.length - limite} gasto(s)` : "";

    reply(
        ctx,
        [
            titulo,
            "",
            `*Total:* ${formatCurrency(total)}`,
            `*Quantidade:* ${gastos.length} gasto(s)`,
            "",
            ...linhas.slice(0, limite),
            extras,
        ].join("\n")
    );
}

async function sendList(ctx) {
    const gastos = await listGastos(5);

    if (gastos.length === 0) {
        reply(ctx, "Nenhum gasto registrado ainda.");
        return;
    }

    const linhas = gastos.map((gasto, index) => `${index + 1}. ${formatGasto(gasto)}`);
    reply(ctx, ["*Últimos gastos:*", "", ...linhas, "", "_Para excluir: *excluir gasto01*_"].join("\n"));
}

function parseDeleteCommand(message) {
    const text = String(message || "").trim();
    const patterns = [
        /^(?:excluir|deletar|remover)\s+(?:todas?\s+)?(gasto\d+)$/i,
        /^(?:excluir|deletar|remover)\s+(gasto\d+)\s+todas?$/i,
    ];

    for (const pattern of patterns) {
        const match = text.match(pattern);
        if (!match) continue;

        const id = match[1].toLowerCase();
        const todasParcelas = /todas?/i.test(text);
        return { id, todasParcelas };
    }

    return null;
}

async function handleDelete(ctx, { id, todasParcelas }) {
    try {
        const result = await deleteGasto(id, { todasParcelas });

        if (result.quantidade > 1) {
            const ids = result.gastos.map((gasto) => gasto.id).join(", ");
            const grupo = result.grupoId ? `\nGrupo: *${result.grupoId}*` : "";
            reply(ctx, `🗑️ *${result.quantidade} parcelas removidas!*${grupo}\nIDs: ${ids}`);
            return;
        }

        reply(ctx, `🗑️ *Gasto removido!*\n${formatGasto(result.gastos[0])}`);
    } catch (err) {
        if (err.code === "P2025") {
            reply(ctx, `Gasto *${id}* não encontrado.`);
            return;
        }

        throw err;
    }
}

async function finishGasto(ctx, session) {
    const gastos = await createGastosParcelados(session.dados);
    clearSession(ctx.userId);

    const primeiro = gastos[0];
    const ultimo = gastos[gastos.length - 1];
    const valorParcela = formatCurrency(primeiro.valor);
    const valorTotal = formatCurrency(gastos.reduce((sum, g) => sum + Number(g.valor), 0));

    const formatData = (data) =>
        new Date(data).toLocaleDateString("pt-BR", { month: "short", year: "numeric" });

    if (gastos.length === 1) {
        reply(
            ctx,
            [
                "✅ *Gasto salvo!*",
                "",
                `ID: ${primeiro.id}`,
                `Valor: ${valorParcela}`,
                `Tag: ${primeiro.tag || "—"}`,
                `Cartão: ${primeiro.cartao}`,
                `Parcela: ${primeiro.parcela}`,
                `Responsável: ${primeiro.responsavel}`,
            ].join("\n")
        );
        return;
    }

    reply(
        ctx,
        [
            `✅ *${gastos.length} gastos criados!*`,
            `Grupo: *${primeiro.grupoId}*`,
            `Parcelas: ${primeiro.parcela} → ${ultimo.parcela}`,
            "",
            `Valor/parcela: ${valorParcela}`,
            `Total: ${valorTotal}`,
            `Tag: ${primeiro.tag || "—"}`,
            `Cartão: ${primeiro.cartao}`,
            `Responsável: ${primeiro.responsavel}`,
            "",
            `IDs: ${primeiro.id} → ${ultimo.id}`,
            `Meses: ${formatData(primeiro.data)} → ${formatData(ultimo.data)}`,
        ].join("\n")
    );
}

async function handleOptionStep(ctx, session, text, opcoes, field) {
    const escolha = resolveOption(text, opcoes);

    if (!escolha) {
        reply(ctx, `Opção inválida. Escolha um número de 1 a ${opcoes.length} ou digite o nome.`);
        reply(ctx, QUESTIONS[field]);
        return false;
    }

    if (isOutro(escolha)) {
        session.awaitingCustom = field;
        askCustomOption(ctx, field);
        return false;
    }

    session.dados[field] = escolha;
    session.step += 1;
    askCurrentStep(ctx);
    return true;
}

async function handleStepAnswer(ctx, text) {
    const session = getSession(ctx.userId);
    if (!session) return;

    if (session.awaitingCustom) {
        const field = session.awaitingCustom;
        const valor = String(text || "").trim();

        if (!valor) {
            askCustomOption(ctx, field);
            return;
        }

        session.dados[field] = valor;
        session.awaitingCustom = null;
        session.step += 1;
        askCurrentStep(ctx);
        return;
    }

    const stepName = STEPS[session.step];

    if (stepName === "valor") {
        const valor = parseValor(text);
        if (valor == null) {
            reply(ctx, "Valor inválido. Envie um número maior que zero.\n(ex: 150 ou 89,90)");
            return;
        }
        session.dados.valor = valor;
    }

    if (stepName === "tag") {
        await handleOptionStep(ctx, session, text, TAGS, "tag");
        return;
    }

    if (stepName === "cartao") {
        await handleOptionStep(ctx, session, text, CARTOES, "cartao");
        return;
    }

    if (stepName === "parcela") {
        const parcela = parseParcela(text);
        if (parcela == null) {
            reply(ctx, "Parcela inválida.\nUse o formato *01/12* (parcela atual/total) ou *12* para 12x.");
            return;
        }
        session.dados.parcela = parcela;
    }

    if (stepName === "responsavel") {
        const responsavel = String(text || "").trim();
        if (!responsavel) {
            reply(ctx, "Responsável não pode ficar vazio. Quem é o *responsável*?");
            return;
        }
        session.dados.responsavel = responsavel;
        await finishGasto(ctx, session);
        return;
    }

    session.step += 1;
    askCurrentStep(ctx);
}

async function handleUserMessage(userId, text, { requireAuth = false, fromMe = false } = {}) {
    const ctx = createContext(userId);

    const allowedPhone = normalizePhone(process.env.MEU_TELEFONE);
    let resolvedUserId = userId;

    if (fromMe && allowedPhone && requireAuth && !isAuthorized(resolvedUserId)) {
        resolvedUserId = allowedPhone;
    }

    ctx.userId = resolvedUserId;

    const message = String(text || "").trim();
    if (!message) return { replies: ctx.replies };

    if (requireAuth && !isAuthorized(resolvedUserId)) {
        console.log(`[Chat] Ignorado (não autorizado): ${resolvedUserId}`);
        return { replies: ctx.replies };
    }

    const command = message.toLowerCase();

    if (command === "ajuda" || command === "help") {
        sendHelp(ctx);
        return { replies: ctx.replies };
    }

    if (command === "cancelar") {
        if (getSession(resolvedUserId)) {
            clearSession(resolvedUserId);
            reply(ctx, "Registro cancelado.");
        } else {
            reply(ctx, "Nenhum registro em andamento.");
        }
        return { replies: ctx.replies };
    }

    if (command === "listar") {
        await sendList(ctx);
        return { replies: ctx.replies };
    }

    const deleteCmd = parseDeleteCommand(message);
    if (deleteCmd) {
        await handleDelete(ctx, deleteCmd);
        return { replies: ctx.replies };
    }

    if (command === "mes") {
        await sendPeriodReport(ctx, { periodo: "mes_atual" });
        return { replies: ctx.replies };
    }

    const query = parseQuery(message);
    if (query?.type === "periodo") {
        await sendPeriodReport(ctx, query);
        return { replies: ctx.replies };
    }

    if (command === "novo" || command === "gasto") {
        startSession(resolvedUserId);
        reply(ctx, "Vamos registrar um gasto.");
        askCurrentStep(ctx);
        return { replies: ctx.replies };
    }

    if (getSession(resolvedUserId)) {
        await handleStepAnswer(ctx, message);
        return { replies: ctx.replies };
    }

    reply(
        ctx,
        "Olá! Envie *novo* para registrar um gasto, *mes* para ver o total do mês, ou *ajuda* para ver os comandos."
    );

    return { replies: ctx.replies };
}

function extractMessages(body) {
    const { event, data } = body ?? {};
    if (event !== "messages.upsert" || !data) return [];

    const items = Array.isArray(data) ? data : [data];
    const messages = [];

    for (const item of items) {
        const messageId = item?.key?.id;
        const text =
            item?.message?.conversation ||
            item?.message?.extendedTextMessage?.text ||
            item?.message?.buttonsResponseMessage?.selectedDisplayText ||
            item?.message?.listResponseMessage?.title;

        if (!text || !item?.key?.remoteJid) continue;
        if (isSentByBot(messageId, text)) continue;

        messages.push({
            remoteJid: item.key.remoteJid,
            text,
            fromMe: Boolean(item?.key?.fromMe),
        });
    }

    return messages;
}

async function handleWebhook(body) {
    const messages = extractMessages(body);

    for (const { remoteJid, text, fromMe } of messages) {
        if (remoteJid.endsWith("@g.us")) continue;

        const userId = phoneFromJid(remoteJid);
        console.log(`[WhatsApp] ${remoteJid}${fromMe ? " (self)" : ""}: ${text}`);

        try {
            const { replies } = await handleUserMessage(userId, text, { requireAuth: true, fromMe });

            for (const message of replies) {
                await sendText(userId, message);
            }
        } catch (err) {
            console.error("[WhatsApp] Erro ao processar mensagem:", err);
            try {
                await sendText(userId, "Ocorreu um erro ao processar sua mensagem. Tente novamente.");
            } catch (sendErr) {
                console.error("[WhatsApp] Erro ao enviar resposta:", sendErr);
            }
        }
    }
}

module.exports = { handleUserMessage, handleWebhook };
