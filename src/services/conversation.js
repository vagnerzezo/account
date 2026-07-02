const { createGastosParcelados, listGastos, listGastosByPeriod, formatGasto, formatCurrency } = require("./gastoService");
const { parseQuery } = require("./queryParser");
const {
    CARTOES,
    TAGS,
    formatOptionsMenu,
    resolveOption,
    isOutro,
    parseParcela,
    isSkip,
} = require("./options");
const { sendText, isSentByBot } = require("./evolution");

const STEPS = ["valor", "descricao", "cartao", "parcela", "responsavel", "tag"];

const QUESTIONS = {
    valor: "Qual o *valor* de cada parcela?\n(ex: 150 ou 89,90)",
    descricao: "Qual a *descrição*?\n(envie *pular* se não quiser)",
    cartao: formatOptionsMenu("*Qual o cartão?*", CARTOES),
    parcela: "Qual a *parcela*?\n(ex: *01/12*, *01/02* ou *12* — cria os meses seguintes automaticamente)",
    responsavel: "Quem é o *responsável*?",
    tag: formatOptionsMenu("*Qual a tag?*", TAGS),
};

const sessions = new Map();

function normalizePhone(value) {
    return String(value || "").replace(/\D/g, "");
}

function phoneFromJid(remoteJid) {
    return normalizePhone(String(remoteJid || "").split("@")[0]);
}

function isAuthorized(phone) {
    const allowed = normalizePhone(process.env.MEU_TELEFONE);
    if (!allowed) return true;
    return phone === allowed || phone.endsWith(allowed) || allowed.endsWith(phone);
}

function parseValor(text) {
    const raw = String(text || "").trim().replace(",", ".");
    const valor = Number(raw);
    if (!Number.isFinite(valor) || valor <= 0) return null;
    return valor;
}

function getSession(phone) {
    return sessions.get(phone);
}

function clearSession(phone) {
    sessions.delete(phone);
}

function startSession(phone) {
    sessions.set(phone, { step: 0, dados: {}, awaitingCustom: null });
}

async function reply(phone, text) {
    await sendText(phone, text);
}

async function askCurrentStep(phone) {
    const session = getSession(phone);
    if (!session) return;

    const stepName = STEPS[session.step];
    await reply(phone, QUESTIONS[stepName]);
}

async function askCustomOption(phone, tipo) {
    const label = tipo === "cartao" ? "cartão" : "tag";
    await reply(phone, `Digite o nome da ${label}:`);
}

async function sendHelp(phone) {
    await reply(
        phone,
        [
            "*Comandos disponíveis:*",
            "• *novo* — registrar um gasto",
            "• *listar* — últimos gastos",
            "• *mes* — total gasto no mês atual",
            "• *Quanto gastei no mês?* — resumo do mês",
            "• *Quanto gastei em alimentação?* — filtro por tag",
            "• *cancelar* — cancelar registro em andamento",
            "• *ajuda* — ver esta mensagem",
        ].join("\n")
    );
}

async function sendPeriodReport(phone, filters = {}) {
    const { gastos, total, label } = await listGastosByPeriod(filters);

    const filtros = [];
    if (filters.tag) filtros.push(`tag: ${filters.tag}`);
    if (filters.cartao) filtros.push(`cartão: ${filters.cartao}`);
    if (filters.responsavel) filtros.push(`responsável: ${filters.responsavel}`);

    const titulo = filtros.length
        ? `📊 *Gastos de ${label}* (${filtros.join(", ")})`
        : `📊 *Gastos de ${label}*`;

    if (gastos.length === 0) {
        await reply(phone, `${titulo}\n\nNenhum gasto encontrado neste período.`);
        return;
    }

    const linhas = gastos.map((gasto, index) => `${index + 1}. ${formatGasto(gasto)}`);
    const limite = 15;
    const extras = gastos.length > limite ? `\n\n... e mais ${gastos.length - limite} gasto(s)` : "";

    await reply(
        phone,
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

async function sendList(phone) {
    const gastos = await listGastos(5);

    if (gastos.length === 0) {
        await reply(phone, "Nenhum gasto registrado ainda.");
        return;
    }

    const linhas = gastos.map((gasto, index) => `${index + 1}. ${formatGasto(gasto)}`);
    await reply(phone, ["*Últimos gastos:*", ...linhas].join("\n"));
}

async function finishGasto(phone, session) {
    const gastos = await createGastosParcelados(session.dados);
    clearSession(phone);

    const primeiro = gastos[0];
    const ultimo = gastos[gastos.length - 1];
    const valorParcela = formatCurrency(primeiro.valor);
    const valorTotal = formatCurrency(gastos.reduce((sum, g) => sum + Number(g.valor), 0));

    const formatData = (data) =>
        new Date(data).toLocaleDateString("pt-BR", { month: "short", year: "numeric" });

    if (gastos.length === 1) {
        await reply(
            phone,
            [
                "✅ *Gasto salvo!*",
                "",
                `ID: ${primeiro.id}`,
                `Valor: ${valorParcela}`,
                `Descrição: ${primeiro.descricao || "—"}`,
                `Cartão: ${primeiro.cartao}`,
                `Parcela: ${primeiro.parcela}`,
                `Responsável: ${primeiro.responsavel}`,
                `Tag: ${primeiro.tag || "—"}`,
            ].join("\n")
        );
        return;
    }

    await reply(
        phone,
        [
            `✅ *${gastos.length} gastos criados!*`,
            `Parcelas: ${primeiro.parcela} → ${ultimo.parcela}`,
            "",
            `Valor/parcela: ${valorParcela}`,
            `Total: ${valorTotal}`,
            `Descrição: ${primeiro.descricao || "—"}`,
            `Cartão: ${primeiro.cartao}`,
            `Responsável: ${primeiro.responsavel}`,
            `Tag: ${primeiro.tag || "—"}`,
            "",
            `IDs: ${primeiro.id} → ${ultimo.id}`,
            `Meses: ${formatData(primeiro.data)} → ${formatData(ultimo.data)}`,
        ].join("\n")
    );
}

async function handleOptionStep(phone, session, text, opcoes, field) {
    const escolha = resolveOption(text, opcoes);

    if (!escolha) {
        await reply(phone, `Opção inválida. Escolha um número de 1 a ${opcoes.length} ou digite o nome.`);
        await reply(phone, QUESTIONS[field]);
        return false;
    }

    if (isOutro(escolha)) {
        session.awaitingCustom = field;
        await askCustomOption(phone, field);
        return false;
    }

    session.dados[field] = escolha;

    if (field === "tag") {
        await finishGasto(phone, session);
        return true;
    }

    session.step += 1;
    await askCurrentStep(phone);
    return true;
}

async function handleStepAnswer(phone, text) {
    const session = getSession(phone);
    if (!session) return;

    if (session.awaitingCustom) {
        const field = session.awaitingCustom;
        const valor = String(text || "").trim();

        if (!valor) {
            await askCustomOption(phone, field);
            return;
        }

        session.dados[field] = valor;
        session.awaitingCustom = null;

        if (field === "tag") {
            await finishGasto(phone, session);
            return;
        }

        session.step += 1;
        await askCurrentStep(phone);
        return;
    }

    const stepName = STEPS[session.step];

    if (stepName === "valor") {
        const valor = parseValor(text);
        if (valor == null) {
            await reply(phone, "Valor inválido. Envie um número maior que zero.\n(ex: 150 ou 89,90)");
            return;
        }
        session.dados.valor = valor;
    }

    if (stepName === "descricao") {
        session.dados.descricao = isSkip(text) ? null : String(text).trim();
    }

    if (stepName === "cartao") {
        await handleOptionStep(phone, session, text, CARTOES, "cartao");
        return;
    }

    if (stepName === "parcela") {
        const parcela = parseParcela(text);
        if (parcela == null) {
            await reply(phone, "Parcela inválida.\nUse o formato *01/12* (parcela atual/total) ou *12* para 12x.");
            return;
        }
        session.dados.parcela = parcela;
    }

    if (stepName === "responsavel") {
        const responsavel = String(text || "").trim();
        if (!responsavel) {
            await reply(phone, "Responsável não pode ficar vazio. Quem é o *responsável*?");
            return;
        }
        session.dados.responsavel = responsavel;
    }

    if (stepName === "tag") {
        await handleOptionStep(phone, session, text, TAGS, "tag");
        return;
    }

    session.step += 1;
    await askCurrentStep(phone);
}

async function handleMessage(remoteJid, text, fromMe = false) {
    const allowedPhone = normalizePhone(process.env.MEU_TELEFONE);
    let phone = phoneFromJid(remoteJid);

    if (fromMe && allowedPhone && !isAuthorized(phone)) {
        phone = allowedPhone;
    }

    const message = String(text || "").trim();

    if (!message) return;
    if (remoteJid.endsWith("@g.us")) return;
    if (!isAuthorized(phone)) {
        console.log(`[WhatsApp] Ignorado (não autorizado): ${phone} jid=${remoteJid}`);
        return;
    }

    const command = message.toLowerCase();

    if (command === "ajuda" || command === "help") {
        await sendHelp(phone);
        return;
    }

    if (command === "cancelar") {
        if (getSession(phone)) {
            clearSession(phone);
            await reply(phone, "Registro cancelado.");
        } else {
            await reply(phone, "Nenhum registro em andamento.");
        }
        return;
    }

    if (command === "listar") {
        await sendList(phone);
        return;
    }

    if (command === "mes") {
        await sendPeriodReport(phone, { periodo: "mes_atual" });
        return;
    }

    const query = parseQuery(message);
    if (query?.type === "periodo") {
        await sendPeriodReport(phone, query);
        return;
    }

    if (command === "novo" || command === "gasto") {
        startSession(phone);
        await reply(phone, "Vamos registrar um gasto.");
        await askCurrentStep(phone);
        return;
    }

    if (getSession(phone)) {
        await handleStepAnswer(phone, message);
        return;
    }

    await reply(
        phone,
        "Olá! Envie *novo* para registrar um gasto, *mes* para ver o total do mês, ou *ajuda* para ver os comandos."
    );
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
        console.log(`[WhatsApp] ${remoteJid}${fromMe ? " (self)" : ""}: ${text}`);
        try {
            await handleMessage(remoteJid, text, fromMe);
        } catch (err) {
            console.error("[WhatsApp] Erro ao processar mensagem:", err);
            const phone = phoneFromJid(remoteJid);
            try {
                await reply(phone, "Ocorreu um erro ao processar sua mensagem. Tente novamente.");
            } catch (sendErr) {
                console.error("[WhatsApp] Erro ao enviar resposta:", sendErr);
            }
        }
    }
}

module.exports = { handleWebhook };
