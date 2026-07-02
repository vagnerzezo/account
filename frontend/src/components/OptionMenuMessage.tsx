import { FormattedText } from "@/components/FormattedText";
import { isOutroOption, type OptionsMenu } from "@/lib/parseOptionsMenu";

type OptionMenuMessageProps = {
  menu: OptionsMenu;
  disabled?: boolean;
  onSelect: (value: string) => void;
};

export function OptionMenuMessage({ menu, disabled, onSelect }: OptionMenuMessageProps) {
  return (
    <div className="mr-auto max-w-[85%] rounded-2xl bg-zinc-100 px-4 py-3 text-sm leading-6 text-zinc-900 dark:bg-white/10 dark:text-zinc-50">
      <p className="whitespace-pre-wrap">
        <FormattedText text={menu.title} />
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {menu.options.map((option, index) => (
          <button
            key={option}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(option)}
            className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50 disabled:opacity-50 dark:border-white/20 dark:bg-zinc-900 dark:text-zinc-50 dark:hover:bg-zinc-800"
          >
            {isOutroOption(option) ? option : `${index + 1}. ${option}`}
          </button>
        ))}
      </div>
    </div>
  );
}
