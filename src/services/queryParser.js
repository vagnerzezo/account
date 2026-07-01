function normalize(text) {
    return String(text || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
}

function parseQuery(text) {
    const msg = normalize(text);

    if (
        /^(quanto gastei|total|gastos|resumo)( do| deste| neste| no| em)? mes(\s+passado)?\??$/.test(msg) ||
        /^mes(\s+passado)?\??$/.test(msg)
    ) {
        const mesPassado = msg.includes("passado");
        return { type: "periodo", periodo: mesPassado ? "mes_passado" : "mes_atual" };
    }

    const tagMatch = msg.match(/^quanto gastei (?:em|de|na tag) (.+?)(\s+(?:no|neste|deste) mes(\s+passado)?)?\??$/);
    if (tagMatch) {
        return {
            type: "periodo",
            periodo: tagMatch[3] ? "mes_passado" : "mes_atual",
            tag: tagMatch[1].trim(),
        };
    }

    const cartaoMatch = msg.match(/^quanto gastei (?:no|com|cartao) (.+?)(\s+(?:no|neste|deste) mes(\s+passado)?)?\??$/);
    if (cartaoMatch) {
        return {
            type: "periodo",
            periodo: cartaoMatch[3] ? "mes_passado" : "mes_atual",
            cartao: cartaoMatch[1].trim(),
        };
    }

    const responsavelMatch = msg.match(/^quanto gastei (?:com o|do|responsavel) (.+?)(\s+(?:no|neste|deste) mes(\s+passado)?)?\??$/);
    if (responsavelMatch) {
        return {
            type: "periodo",
            periodo: responsavelMatch[3] ? "mes_passado" : "mes_atual",
            responsavel: responsavelMatch[1].trim(),
        };
    }

    return null;
}

module.exports = { parseQuery };
