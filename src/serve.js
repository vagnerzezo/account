require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { createGastosParcelados, listGastos, deleteGasto } = require("./services/gastoService");
const { handleUserMessage, handleWebhook } = require("./services/conversation");
const app = express();

app.use(cors());
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// criar gasto
app.post("/gastos", async (req, res) => {
    const {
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

// chat web
app.post("/chat/message", async (req, res) => {
    const { text, sessionId = "default" } = req.body ?? {};

    if (!text || !String(text).trim()) {
        return res.status(400).json({ erro: "Campo 'text' é obrigatório" });
    }

    try {
        const { replies } = await handleUserMessage(String(sessionId), String(text).trim());
        return res.status(200).json({ replies });
    } catch (err) {
        console.error("[Chat] Erro ao processar mensagem:", err);
        return res.status(500).json({ erro: "Erro ao processar mensagem" });
    }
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
    const todasParcelas = req.query.todasParcelas === "true" || req.query.todas === "true";

    try {
        const result = await deleteGasto(id, { todasParcelas });

        if (result.quantidade === 1) {
            return res.status(200).json(result.gastos[0]);
        }

        return res.status(200).json(result);
    } catch (err) {
        if (err.code === "P2025") {
            return res.status(404).json({ erro: "Gasto não encontrado" });
        }

        if (err.message?.includes("obrigatório")) {
            return res.status(400).json({ erro: err.message });
        }

        console.error(err);
        return res.status(500).json({ erro: "Erro ao deletar gasto" });
    }
});

const port = process.env.PORT || 3001;

app.listen(port, () => {
    console.log(`Servidor rodando na porta ${port}`);
});
