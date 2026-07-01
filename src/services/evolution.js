const EVOLUTION_URL = process.env.EVOLUTION_URL || "http://localhost:8080";
const EVOLUTION_API_KEY = process.env.EVOLUTION_API_KEY || "";
const EVOLUTION_INSTANCE = process.env.EVOLUTION_INSTANCE || "account";

const sentMessageIds = new Set();
const sentMessageTexts = new Set();

function trackSentMessage(result, text) {
    const id = result?.key?.id;
    if (id) {
        sentMessageIds.add(id);
        setTimeout(() => sentMessageIds.delete(id), 60_000);
    }

    const normalized = String(text || "").trim();
    if (normalized) {
        sentMessageTexts.add(normalized);
        setTimeout(() => sentMessageTexts.delete(normalized), 60_000);
    }
}

function isSentByBot(messageId, text) {
    if (messageId && sentMessageIds.has(messageId)) return true;
    return sentMessageTexts.has(String(text || "").trim());
}

async function sendText(number, text) {
    const url = `${EVOLUTION_URL}/message/sendText/${EVOLUTION_INSTANCE}`;

    const response = await fetch(url, {
        method: "POST",
        headers: {
            apikey: EVOLUTION_API_KEY,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ number, text }),
    });

    if (!response.ok) {
        const body = await response.text();
        throw new Error(`Evolution sendText ${response.status}: ${body}`);
    }

    const result = await response.json();
    trackSentMessage(result, text);
    return result;
}

module.exports = { sendText, isSentByBot };
