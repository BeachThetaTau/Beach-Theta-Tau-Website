import { useId, useMemo, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { LuChevronDown } from "react-icons/lu";
import { filterOptions, findOption, type ComboboxOption } from "./filter-options";

interface ComboboxProps {
  id: string;
  value: string;
  options: readonly ComboboxOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  /** Maximum number of suggestions rendered at once. */
  maxResults?: number;
  invalid?: boolean;
}

/**
 * A strict, searchable single-select. The person can open the full list or type
 * to narrow it, but the committed value is always one of `options` (or empty):
 * free text that doesn't match an option is discarded when focus leaves.
 */
export function Combobox({
  id,
  value,
  options,
  onChange,
  placeholder,
  maxResults = 100,
  invalid = false,
}: ComboboxProps) {
  const listId = useId();
  // `null` means "show the committed value"; a string means the person is typing.
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const results = useMemo(
    () => (open ? filterOptions(options, query ?? "", maxResults) : []),
    [open, options, query, maxResults],
  );
  const optionId = (index: number) => `${listId}-option-${index}`;

  const openList = () => {
    if (open) return;
    const selectedIndex = filterOptions(options, "", maxResults).findIndex(
      (option) => option.value === value,
    );
    setActiveIndex(Math.max(selectedIndex, 0));
    setOpen(true);
  };

  const commit = (option: ComboboxOption) => {
    onChange(option.value);
    setQuery(null);
    setOpen(false);
  };

  const handleInput = (event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value);
    setActiveIndex(0);
    setOpen(true);
  };

  const handleBlur = () => {
    if (query !== null) {
      if (!query.trim()) onChange("");
      else {
        const exact = findOption(options, query);
        if (exact) onChange(exact.value);
      }
    }
    setQuery(null);
    setOpen(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (!open) openList();
        else setActiveIndex((index) => Math.min(index + 1, results.length - 1));
        break;
      case "ArrowUp":
        event.preventDefault();
        if (!open) openList();
        else setActiveIndex((index) => Math.max(index - 1, 0));
        break;
      case "Enter":
        if (open) {
          event.preventDefault();
          const option = results[activeIndex];
          if (option) commit(option);
        }
        break;
      case "Escape":
        if (open) {
          event.preventDefault();
          setQuery(null);
          setOpen(false);
        }
        break;
    }
  };

  const activeOption = open ? results[activeIndex] : undefined;

  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeOption ? optionId(activeIndex) : undefined}
        aria-invalid={invalid || undefined}
        placeholder={placeholder}
        className="w-full rounded-md border border-line bg-white py-2.5 pl-3 pr-10 text-base text-text outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/30 aria-[invalid=true]:border-red-500"
        value={query ?? value}
        onChange={handleInput}
        onFocus={openList}
        onClick={openList}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
      />
      <LuChevronDown
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
        aria-hidden="true"
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          // Keep focus in the input so a click selects before blur discards the text.
          onMouseDown={(event) => event.preventDefault()}
          className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-md border border-line bg-white py-1 shadow-card"
        >
          {results.length === 0 ? (
            <li role="presentation" className="px-3 py-2 text-sm text-muted">
              No matches. Try a different search.
            </li>
          ) : (
            results.map((option, index) => (
              <li
                key={option.value}
                id={optionId(index)}
                role="option"
                aria-selected={option.value === value}
                ref={(element) => {
                  if (index === activeIndex) element?.scrollIntoView?.({ block: "nearest" });
                }}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => commit(option)}
                className={`cursor-pointer px-3 py-2 text-base text-text ${
                  index === activeIndex ? "bg-surface-soft" : ""
                } ${option.value === value ? "font-semibold text-brand" : ""}`}
              >
                {option.value}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
