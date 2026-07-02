export type OptionsMenu = {
  title: string;
  options: string[];
};

const OPTION_LINE = /^\d+\.\s+.+$/;
const PROMPT_LINE = /responda com o/i;

export function parseOptionsMenu(text: string): OptionsMenu | null {
  const lines = text.split("\n").map((line) => line.trim());

  const nonEmpty = lines.filter(Boolean);
  if (nonEmpty.length < 3) return null;

  const lastLine = nonEmpty[nonEmpty.length - 1];
  if (!PROMPT_LINE.test(lastLine)) return null;

  const optionLines = nonEmpty.filter((line) => OPTION_LINE.test(line));
  if (optionLines.length === 0) return null;

  const options = optionLines.map((line) => line.replace(/^\d+\.\s+/, ""));
  const firstOptionIndex = nonEmpty.findIndex((line) => OPTION_LINE.test(line));
  const title = nonEmpty.slice(0, firstOptionIndex).join("\n");

  if (!title) return null;

  return { title, options };
}

export function isOutroOption(label: string): boolean {
  return label.trim().toLowerCase() === "outro";
}
