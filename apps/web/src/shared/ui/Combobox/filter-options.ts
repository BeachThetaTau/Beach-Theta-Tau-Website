export interface ComboboxOption {
  value: string;
  /** Extra search terms (abbreviations, synonyms) that are not displayed. */
  keywords?: readonly string[];
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * Returns the options matching a free-text query, best matches first.
 *
 * Every whitespace-separated token in the query must match the start of a word
 * in the option's label or keywords, so "comp sci" finds "Computer Science". An empty
 * query returns the options in their original order.
 */
export function filterOptions(
  options: readonly ComboboxOption[],
  query: string,
  limit = Number.POSITIVE_INFINITY,
): ComboboxOption[] {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return options.slice(0, limit);

  const tokens = normalizedQuery.split(" ");
  const ranked: Array<{ option: ComboboxOption; score: number; index: number }> = [];

  options.forEach((option, index) => {
    const label = normalize(option.value);
    const keywords = (option.keywords ?? []).map(normalize);
    // Tokens must match the start of a word, so "cs" finds "Computer Science"
    // (via its alias) but not "Mathematics".
    const words = [label, ...keywords].join(" ").split(" ");
    if (!tokens.every((token) => words.some((word) => word.startsWith(token)))) return;

    let score = 3;
    if (label === normalizedQuery || keywords.includes(normalizedQuery)) score = 0;
    else if (label.startsWith(normalizedQuery)) score = 1;
    else if (tokens.every((token) => label.split(" ").some((word) => word.startsWith(token))))
      score = 2;
    ranked.push({ option, score, index });
  });

  return ranked
    .sort((left, right) => left.score - right.score || left.index - right.index)
    .slice(0, limit)
    .map(({ option }) => option);
}

/** Case-insensitive lookup of an option by its exact label. */
export function findOption(
  options: readonly ComboboxOption[],
  value: string,
): ComboboxOption | undefined {
  const target = value.trim().toLowerCase();
  if (!target) return undefined;
  return options.find((option) => option.value.toLowerCase() === target);
}
