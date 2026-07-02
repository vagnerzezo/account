"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FormattedText } from "@/components/FormattedText";
import { OptionMenuMessage } from "@/components/OptionMenuMessage";
import { TypingIndicator } from "@/components/TypingIndicator";
import { parseOptionsMenu } from "@/lib/parseOptionsMenu";
import Image from "next/image";

type ChatMessage = { id: string; role: "user" | "bot"; text: string };

function getActiveOptionsMenu(messages: ChatMessage[]) {
  const last = messages[messages.length - 1];
  if (!last || last.role !== "bot") return null;
  return parseOptionsMenu(last.text);
}

export default function Home() {
  const apiBaseUrl = useMemo(() => {
    return process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3001";
  }, []);

  const [sessionId, setSessionId] = useState("default");

  useEffect(() => {
    const key = "accountapp.chat.sessionId";
    const existing = window.localStorage.getItem(key);
    if (existing) {
      setSessionId(existing);
      return;
    }

    const created = `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(key, created);
    setSessionId(created);
  }, []);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "bot",
      text:
        "Digite *ajuda* para comandos, ou *novo* para registrar.",
    },
  ]);
  const [text, setText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const activeOptionsMenu = useMemo(() => getActiveOptionsMenu(messages), [messages]);
  const showInput = activeOptionsMenu === null;

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, isSending]);

  useEffect(() => {
    if (showInput && !isSending) {
      inputRef.current?.focus();
    }
  }, [showInput, isSending]);

  async function sendMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || isSending) return;

    setError(null);
    setIsSending(true);
    setText("");

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", text: trimmed };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await fetch(`${apiBaseUrl}/chat/message`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed, sessionId }),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) {
        const msg = body?.erro || `Erro HTTP ${res.status}`;
        throw new Error(msg);
      }

      const replies: string[] = Array.isArray(body?.replies) ? body.replies : [];
      if (replies.length === 0) return;

      setMessages((prev) => [
        ...prev,
        ...replies.map((t, idx) => ({
          id: `b-${Date.now()}-${idx}`,
          role: "bot" as const,
          text: String(t),
        })),
      ]);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Falha ao enviar mensagem";
      setError(message);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "bot",
          text: "Ocorreu um erro ao falar com a API. Verifique se o backend está rodando.",
        },
      ]);
    } finally {
      setIsSending(false);
    }
  }

  async function send() {
    await sendMessage(text);
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-zinc-50 text-zinc-950 dark:bg-black dark:text-zinc-50">
      <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-4 py-4">
        <header className="shrink-0 flex items-start justify-between gap-4">
          <div className="flex items-center gap-2">
          <Image src="/vz.svg" alt="Account" width={40} height={40} className="invert" />
            <h1 className="text-xl font-semibold tracking-tight">Account </h1>
          </div>
        </header>

        <main className="mt-4 flex min-h-0 flex-1 flex-col gap-3">
          <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-zinc-950">
            <div className="flex flex-col gap-3">
              {messages.map((m, index) => {
                const menu = m.role === "bot" ? parseOptionsMenu(m.text) : null;
                const isActiveMenu =
                  menu !== null && index === messages.length - 1 && !isSending;

                if (menu && isActiveMenu) {
                  return (
                    <OptionMenuMessage
                      key={m.id}
                      menu={menu}
                      disabled={isSending}
                      onSelect={(value) => void sendMessage(value)}
                    />
                  );
                }

                return (
                  <div
                    key={m.id}
                    className={[
                      "max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6",
                      m.role === "user"
                        ? "ml-auto bg-zinc-900 text-white dark:bg-white dark:text-black"
                        : "mr-auto bg-zinc-100 text-zinc-900 dark:bg-white/10 dark:text-zinc-50",
                    ].join(" ")}
                  >
                    {m.role === "bot" ? <FormattedText text={m.text} /> : m.text}
                  </div>
                );
              })}
              {isSending ? <TypingIndicator /> : null}
            </div>
          </div>

          {showInput ? (
            <form className="shrink-0 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
              <div className="flex-1 items-center">
                <label className="sr-only" htmlFor="msg">
                  Mensagem
                </label>
                <textarea
                  ref={inputRef}
                  id="msg"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  rows={2}
                  placeholder="Digite sua mensagem"
                  className="w-full h-11 px-4 py-2 flex items-center resize-none rounded-2xl border border-zinc-200 bg-white text-sm outline-none focus:border-zinc-400 dark:border-white/10 dark:bg-zinc-950 dark:focus:border-white/30"
                  disabled={isSending}
                />
                {error ? (
                  <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p>
                ) : null}
              </div>
              <button
                type="submit"
                disabled={isSending || !text.trim()}
                className="h-11 rounded-2xl bg-zinc-900 px-5 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
              >
                Enviar
              </button>
            </form>
          ) : null}
        </main>
      </div>
    </div>
  );
}
