export function TypingIndicator() {
  return (
    <div
      className="mr-auto max-w-[85%] rounded-2xl bg-zinc-100 px-4 py-3 dark:bg-white/10"
      aria-label="Digitando"
      role="status"
    >
      <div className="typing-dots flex items-center gap-1.5">
        <span className="typing-dot" />
        <span className="typing-dot" />
        <span className="typing-dot" />
      </div>
    </div>
  );
}
