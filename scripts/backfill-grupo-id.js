require("dotenv").config();

const prisma = require("../src/prisma");
const { parseParcelaInfo } = require("../src/services/options");

async function findParcelasRelacionadas(gasto, candidatos) {
    const info = parseParcelaInfo(gasto.parcela);
    if (!info || info.total <= 1) return [gasto];

    const totalStr = String(info.total).padStart(2, "0");
    const criadoEmStart = new Date(gasto.criadoEm);
    criadoEmStart.setSeconds(criadoEmStart.getSeconds() - 2);
    const criadoEmEnd = new Date(gasto.criadoEm);
    criadoEmEnd.setSeconds(criadoEmEnd.getSeconds() + 2);

    const relacionados = candidatos.filter((item) => {
        if (item.grupoId) return false;
        if (item.cartao !== gasto.cartao) return false;
        if (item.responsavel !== gasto.responsavel) return false;
        if (String(item.valor) !== String(gasto.valor)) return false;
        if (item.tag !== gasto.tag) return false;
        if (!item.parcela.endsWith(`/${totalStr}`)) return false;
        if (item.criadoEm < criadoEmStart || item.criadoEm > criadoEmEnd) return false;
        return true;
    });

    return relacionados.length > 0 ? relacionados : [gasto];
}

async function nextGrupoId(existing) {
    let max = 0;
    for (const grupoId of existing) {
        const num = parseInt(String(grupoId).slice(3), 10);
        if (!Number.isNaN(num) && num > max) max = num;
    }
    return `grp${String(max + 1).padStart(2, "0")}`;
}

async function main() {
    const gastos = await prisma.gasto.findMany({
        where: { grupoId: null },
        orderBy: { criadoEm: "asc" },
    });

    const gruposExistentes = await prisma.gasto.findMany({
        where: { grupoId: { not: null } },
        select: { grupoId: true },
        distinct: ["grupoId"],
    });

    const grupoIds = new Set(gruposExistentes.map((item) => item.grupoId));
    const processados = new Set();
    let atualizados = 0;

    for (const gasto of gastos) {
        if (processados.has(gasto.id)) continue;

        const info = parseParcelaInfo(gasto.parcela);
        if (!info || info.total <= 1) continue;

        const relacionados = await findParcelasRelacionadas(
            gasto,
            gastos.filter((item) => !processados.has(item.id))
        );

        if (relacionados.length <= 1) continue;

        const grupoId = await nextGrupoId(grupoIds);
        grupoIds.add(grupoId);

        await prisma.gasto.updateMany({
            where: { id: { in: relacionados.map((item) => item.id) } },
            data: { grupoId },
        });

        for (const item of relacionados) {
            processados.add(item.id);
        }

        atualizados += relacionados.length;
        console.log(`Grupo ${grupoId}: ${relacionados.map((item) => item.id).join(", ")}`);
    }

    console.log(`Backfill concluído. ${atualizados} gasto(s) atualizado(s).`);
}

main()
    .catch((err) => {
        console.error(err);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
