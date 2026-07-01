require("dotenv").config();
const express = require("express");
const { createGastosParcelados, listGastos } = require("./services/gastoService");
const { handleWebhook } = require("./services/conversation");
const prisma = require("./prisma");
const app = express();

app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// criar gasto
app.post("/gastos", async (req, res) => {
    const {
        descricao,
        tag,
        valor,
        valorTotal,
        parcela,
        quantidadeParcelas,
        data,
        dataCompra,
        cartao,
        responsavel,
    } = req.body;

    const valorGasto = valor ?? valorTotal;
    const parcelaGasto = String(quantidadeParcelas ?? parcela ?? "01/01");
    const dataGasto = (dataCompra || data) ? new Date(dataCompra || data) : undefined;

    try {
        const gastos = await createGastosParcelados({
            descricao,
            tag,
            valor: valorGasto,
            parcela: parcelaGasto,
            data: dataGasto,
            cartao,
            responsavel,
        });

        if (gastos.length === 1) {
            return res.status(201).json(gastos[0]);
        }

        return res.status(201).json({
            quantidade: gastos.length,
            gastos,
        });
    } catch (err) {
        if (err.message.includes("obrigatórios") || err.message.includes("valor")) {
            return res.status(400).json({ erro: err.message });
        }

        console.error(err);
        return res.status(500).json({ erro: "Erro ao salvar gasto" });
    }
});

// listar gastos
app.get("/gastos", async (req, res) => {
    const gastos = await listGastos();
    return res.status(200).json(gastos);
});

// webhook Evolution (WhatsApp)
app.get("/webhook/whatsapp", (_req, res) => {
    res.json({ ok: true, message: "Webhook WhatsApp ativo" });
});

app.post("/webhook/whatsapp", (req, res) => {
    res.sendStatus(200);

    handleWebhook(req.body).catch((err) => {
        console.error("[Webhook Evolution] Erro:", err);
    });
});

// deletar gasto
app.delete("/gastos/:id", async (req, res) => {
    const { id } = req.params;

    try {
        const gasto = await prisma.gasto.delete({
            where: { id },
        });
        return res.status(200).json(gasto);
    } catch (err) {
        if (err.code === "P2025") {
            return res.status(404).json({ erro: "Gasto não encontrado" });
        }

        console.error(err);
        return res.status(500).json({ erro: "Erro ao deletar gasto" });
    }
});

const port = process.env.PORT || 3001;

app.listen(port, () => {
    console.log(`Servidor rodando na porta ${port}`);
});
