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

async function nextGrupoId() {
    const gastos = await prisma.gasto.findMany({
        where: { grupoId: { startsWith: "grp" } },
        select: { grupoId: true },
        distinct: ["grupoId"],
    });

    let max = 0;
    for (const { grupoId } of gastos) {
        if (!grupoId) continue;
        const num = parseInt(grupoId.slice(3), 10);
        if (!Number.isNaN(num) && num > max) max = num;
    }

    return `grp${String(max + 1).padStart(2, "0")}`;
}

async function createGasto({
    tag,
    valor,
    parcela,
    data,
    cartao,
    responsavel,
    grupoId = null,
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
            grupoId: grupoId || null,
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
    const grupoId = await nextGrupoId();
    const gastos = [];

    for (let parcelaAtual = info.inicio; parcelaAtual <= info.total; parcelaAtual += 1) {
        const mesOffset = parcelaAtual - info.inicio;
        const gasto = await createGasto({
            ...dados,
            grupoId,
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

async function findGastosByGrupo(grupoId) {
    return prisma.gasto.findMany({
        where: { grupoId },
        orderBy: { parcela: "asc" },
    });
}

async function deleteGasto(id, { todasParcelas = false } = {}) {
    const gastoId = String(id || "").trim();
    if (!gastoId) {
        throw new Error("ID do gasto é obrigatório");
    }

    const gasto = await prisma.gasto.findUnique({ where: { id: gastoId } });
    if (!gasto) {
        const err = new Error("Gasto não encontrado");
        err.code = "P2025";
        throw err;
    }

    let alvos = [gasto];

    if (gasto.grupoId) {
        alvos = await findGastosByGrupo(gasto.grupoId);
    } else if (todasParcelas) {
        alvos = await findParcelasRelacionadas(gasto);
    }

    await prisma.gasto.deleteMany({
        where: { id: { in: alvos.map((g) => g.id) } },
    });

    return {
        quantidade: alvos.length,
        gastos: alvos,
        grupoId: gasto.grupoId || null,
    };
}

async function findParcelasRelacionadas(gasto) {
    const { parseParcelaInfo } = require("./options");
    const info = parseParcelaInfo(gasto.parcela);

    if (!info || info.total <= 1) {
        return [gasto];
    }

    const totalStr = String(info.total).padStart(2, "0");
    const criadoEmStart = new Date(gasto.criadoEm);
    criadoEmStart.setSeconds(criadoEmStart.getSeconds() - 2);
    const criadoEmEnd = new Date(gasto.criadoEm);
    criadoEmEnd.setSeconds(criadoEmEnd.getSeconds() + 2);

    const relacionados = await prisma.gasto.findMany({
        where: {
            cartao: gasto.cartao,
            responsavel: gasto.responsavel,
            valor: gasto.valor,
            tag: gasto.tag,
            parcela: { endsWith: `/${totalStr}` },
            criadoEm: { gte: criadoEmStart, lte: criadoEmEnd },
        },
        orderBy: { parcela: "asc" },
    });

    return relacionados.length > 0 ? relacionados : [gasto];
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
        gasto.tag || "—",
        gasto.cartao,
        `${gasto.parcela}`,
        gasto.responsavel,
    ];

    return partes.join(" | ");
}

module.exports = {
    createGasto,
    createGastosParcelados,
    listGastos,
    listGastosByPeriod,
    deleteGasto,
    formatGasto,
    formatCurrency,
};
