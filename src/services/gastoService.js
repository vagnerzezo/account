const prisma = require("../prisma");

async function nextGastoId() {
    const gastos = await prisma.gasto.findMany({
        where: { id: { startsWith: "gasto" } },
        select: { id: true },
    });

    let max = 0;
    for (const { id } of gastos) {
        const num = parseInt(id.slice(5), 10);
        if (!Number.isNaN(num) && num > max) max = num;
    }

    return `gasto${String(max + 1).padStart(2, "0")}`;
}

async function createGasto({
    descricao,
    tag,
    valor,
    parcela,
    data,
    cartao,
    responsavel,
}) {
    if (valor == null || !cartao || !responsavel) {
        throw new Error("Campos obrigatórios: valor, cartao, responsavel");
    }

    const valorNum = Number(valor);
    if (!Number.isFinite(valorNum) || valorNum <= 0) {
        throw new Error("valor deve ser um número maior que zero");
    }

    return prisma.gasto.create({
        data: {
            id: await nextGastoId(),
            descricao: descricao || null,
            tag: tag || null,
            valor: valorNum,
            parcela: String(parcela ?? "01/01"),
            data: data ? new Date(data) : undefined,
            cartao: String(cartao).trim(),
            responsavel: String(responsavel).trim(),
        },
    });
}

function addMonths(date, months) {
    const result = new Date(date);
    const day = result.getDate();
    result.setMonth(result.getMonth() + months);

    if (result.getDate() < day) {
        result.setDate(0);
    }

    return result;
}

function formatParcela(numero, total) {
    return `${String(numero).padStart(2, "0")}/${String(total).padStart(2, "0")}`;
}

async function createGastosParcelados(dados) {
    const { parseParcelaInfo } = require("./options");
    const info = parseParcelaInfo(dados.parcela);

    if (!info || info.total <= 1) {
        return [await createGasto(dados)];
    }

    const baseDate = dados.data ? new Date(dados.data) : new Date();
    const gastos = [];

    for (let parcelaAtual = info.inicio; parcelaAtual <= info.total; parcelaAtual += 1) {
        const mesOffset = parcelaAtual - info.inicio;
        const gasto = await createGasto({
            ...dados,
            parcela: formatParcela(parcelaAtual, info.total),
            data: addMonths(baseDate, mesOffset),
        });
        gastos.push(gasto);
    }

    return gastos;
}

async function listGastos(limit = 10) {
    return prisma.gasto.findMany({
        orderBy: { criadoEm: "desc" },
        take: limit,
    });
}

function formatCurrency(valor) {
    return Number(valor).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
    });
}

function getMonthBounds(referenceDate = new Date(), offsetMonths = 0) {
    const date = new Date(referenceDate);
    date.setDate(1);
    date.setHours(0, 0, 0, 0);
    date.setMonth(date.getMonth() + offsetMonths);

    const start = new Date(date);
    const end = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);

    const label = start.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

    return { start, end, label };
}

async function listGastosByPeriod({ periodo = "mes_atual", tag, cartao, responsavel } = {}) {
    const offset = periodo === "mes_passado" ? -1 : 0;
    const { start, end, label } = getMonthBounds(new Date(), offset);

    const where = {
        data: { gte: start, lte: end },
    };

    if (tag) {
        where.tag = { contains: tag, mode: "insensitive" };
    }

    if (cartao) {
        where.cartao = { contains: cartao, mode: "insensitive" };
    }

    if (responsavel) {
        where.responsavel = { contains: responsavel, mode: "insensitive" };
    }

    const gastos = await prisma.gasto.findMany({
        where,
        orderBy: { data: "desc" },
    });

    const total = gastos.reduce((sum, gasto) => sum + Number(gasto.valor), 0);

    return { gastos, total, label, start, end };
}

function formatGasto(gasto) {
    const valor = formatCurrency(gasto.valor);

    const partes = [
        gasto.id,
        valor,
        gasto.descricao || "—",
        gasto.cartao,
        `${gasto.parcela}`,
        gasto.responsavel,
        gasto.tag || "—",
    ];

    return partes.join(" | ");
}

module.exports = {
    createGasto,
    createGastosParcelados,
    listGastos,
    listGastosByPeriod,
    formatGasto,
    formatCurrency,
};
