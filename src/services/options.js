const CARTOES = ["Inter", "Nu", "Nu empresa", "Bradesco", "Sicred", "Santander", "Outro"];

const TAGS = ["mercado", "comida", "gasolina", "carro", "farmácia", "pix", "Outro"];

function formatOptionsMenu(titulo, opcoes) {
    const linhas = opcoes.map((opcao, index) => `${index + 1}. ${opcao}`);
    return [
        titulo,
        "",
        ...linhas,
        "",
        "Responda com o *número* ou *nome* da opção.",
    ].join("\n");
}

function normalizeText(text) {
    return String(text || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
}

function resolveOption(text, opcoes) {
    const trimmed = String(text || "").trim();
    if (!trimmed) return null;

    const numero = parseInt(trimmed, 10);
    if (Number.isFinite(numero) && numero >= 1 && numero <= opcoes.length) {
        return opcoes[numero - 1];
    }

    const busca = normalizeText(trimmed);
    const exata = opcoes.find((opcao) => normalizeText(opcao) === busca);
    if (exata) return exata;

    const parcial = opcoes.find((opcao) => normalizeText(opcao).startsWith(busca));
    return parcial || null;
}

function isOutro(opcao) {
    return normalizeText(opcao) === "outro";
}

function parseParcela(text) {
    const raw = String(text || "").trim();

    if (!raw || isSkip(raw)) return "01/01";

    const slashMatch = raw.match(/^(\d{1,2})\s*\/\s*(\d{1,2})$/);
    if (slashMatch) {
        const atual = parseInt(slashMatch[1], 10);
        const total = parseInt(slashMatch[2], 10);
        if (atual >= 1 && total >= 1 && atual <= total) {
            return `${String(atual).padStart(2, "0")}/${String(total).padStart(2, "0")}`;
        }
        return null;
    }

    const totalMatch = raw.match(/^(\d{1,2})\s*x?$/i);
    if (totalMatch) {
        const total = parseInt(totalMatch[1], 10);
        if (total >= 1) {
            return `01/${String(total).padStart(2, "0")}`;
        }
    }

    return null;
}

function isSkip(text) {
    const value = normalizeText(text);
    return value === "pular" || value === "-" || value === "skip";
}

function parseParcelaInfo(parcela) {
    const match = String(parcela || "").match(/^(\d{2})\/(\d{2})$/);
    if (!match) return null;

    const inicio = parseInt(match[1], 10);
    const total = parseInt(match[2], 10);

    if (inicio < 1 || total < 1 || inicio > total) return null;

    return { inicio, total };
}

function isParcelado(parcela) {
    const info = parseParcelaInfo(parcela);
    return Boolean(info && info.total > 1);
}

module.exports = {
    CARTOES,
    TAGS,
    formatOptionsMenu,
    resolveOption,
    isOutro,
    parseParcela,
    parseParcelaInfo,
    isParcelado,
    isSkip,
};
