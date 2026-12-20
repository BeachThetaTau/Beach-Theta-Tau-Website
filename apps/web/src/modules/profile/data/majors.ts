import type { ComboboxOption } from "@/shared/ui/Combobox/filter-options";

/**
 * The majors a member can pick from: engineering majors plus Computer Science,
 * in the order shown in the dropdown before the person starts typing.
 *
 * `keywords` are search-only aliases, so "cs", "ee" or "comp sci" all work.
 */
export const MAJOR_OPTIONS: readonly ComboboxOption[] = [
  { value: "Aerospace Engineering", keywords: ["aero", "ae"] },
  { value: "Biomedical Engineering", keywords: ["bme", "bioengineering"] },
  { value: "Chemical Engineering", keywords: ["chem e", "cheme"] },
  { value: "Civil Engineering", keywords: ["ce", "civil"] },
  { value: "Computer Engineering", keywords: ["cpe", "ce", "comp e"] },
  { value: "Computer Science", keywords: ["cs", "cecs", "comp sci", "software"] },
  { value: "Electrical Engineering", keywords: ["ee", "eleg", "electronics"] },
  { value: "Environmental Engineering", keywords: ["env e"] },
  { value: "Industrial Engineering", keywords: ["ie", "systems"] },
  { value: "Materials Engineering", keywords: ["mate", "materials science"] },
  { value: "Mechanical Engineering", keywords: ["me", "mech e", "mechanical"] },
];

export const MAJORS: readonly string[] = MAJOR_OPTIONS.map((option) => option.value);

/** Dropdown entry that lets a member type a major that isn't in the list. */
export const OTHER_MAJOR = "Other";

/** The listed majors followed by "Other", which always stays at the bottom. */
export const MAJOR_DROPDOWN_OPTIONS: readonly ComboboxOption[] = [
  ...MAJOR_OPTIONS,
  { value: OTHER_MAJOR },
];
