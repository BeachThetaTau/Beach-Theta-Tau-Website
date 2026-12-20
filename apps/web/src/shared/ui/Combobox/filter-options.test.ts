import { describe, expect, it } from "vitest";
import { filterOptions, findOption, type ComboboxOption } from "./filter-options";

const options: ComboboxOption[] = [
  { value: "Computer Engineering", keywords: ["cpe"] },
  { value: "Computer Science", keywords: ["cs", "comp sci"] },
  { value: "Electrical Engineering", keywords: ["ee"] },
  { value: "Mechanical Engineering", keywords: ["me"] },
  { value: "Mathematics", keywords: ["math"] },
];
const values = (list: ComboboxOption[]) => list.map((option) => option.value);

describe("filterOptions", () => {
  it("returns everything in order for an empty query and honors the limit", () => {
    expect(values(filterOptions(options, "  "))).toEqual(values(options));
    expect(filterOptions(options, "", 2)).toHaveLength(2);
  });
  it("matches every token against word starts, case- and punctuation-insensitively", () => {
    expect(values(filterOptions(options, "ENGINEERING"))).toEqual([
      "Computer Engineering",
      "Electrical Engineering",
      "Mechanical Engineering",
    ]);
    expect(values(filterOptions(options, "mech eng"))).toEqual(["Mechanical Engineering"]);
    expect(values(filterOptions(options, "science computer"))).toEqual(["Computer Science"]);
  });
  it("matches aliases and ranks exact alias matches first", () => {
    expect(values(filterOptions(options, "cs"))).toEqual(["Computer Science"]);
    expect(values(filterOptions(options, "ee"))).toEqual(["Electrical Engineering"]);
  });
  it("ranks prefix matches ahead of substring matches", () => {
    expect(values(filterOptions(options, "m"))[0]).toBe("Mechanical Engineering");
  });
  it("returns nothing when no option matches", () => {
    expect(filterOptions(options, "zzz")).toEqual([]);
  });
});

describe("findOption", () => {
  it("finds by exact label ignoring case and whitespace", () => {
    expect(findOption(options, " computer science ")?.value).toBe("Computer Science");
    expect(findOption(options, "comp")).toBeUndefined();
    expect(findOption(options, "")).toBeUndefined();
  });
});
