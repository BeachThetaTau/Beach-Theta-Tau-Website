import { describe, expect, it } from "vitest";
import { isCustomMajor, normalizeProfile, validateProfile } from "./profile.schema";

describe("profile normalization", () => {
  it("trims fields and standardizes class and engineering names without mutating the input", () => {
    const input = Object.freeze({
      name: " Alex Smith ",
      class: " alpha   beta CLASS ",
      major: " mechanical ENGINEER ",
      gradYear: " 2027 ",
      linkedIn: " https://example.com/alex ",
    });
    expect(normalizeProfile(input)).toEqual({
      name: "Alex Smith",
      class: "Alpha Beta",
      major: "Mechanical Engineering",
      gradYear: "2027",
      linkedIn: "https://example.com/alex",
    });
    expect(input.name).toBe(" Alex Smith ");
  });
  it("supports absent optional fields and is idempotent", () => {
    const profile = { name: "Alex", class: "Alpha", major: undefined };
    expect(normalizeProfile(profile)).toEqual(profile);
    expect(normalizeProfile(normalizeProfile(profile))).toEqual(profile);
  });
});

describe("profile validation", () => {
  it("allows blank optional fields", () => {
    expect(
      validateProfile({ name: "Alex", class: "", gradYear: "", linkedIn: "", resumeLink: "" }),
    ).toEqual([]);
  });
  it("reports independent errors together", () => {
    expect(
      validateProfile({
        name: " ",
        class: "Alpha",
        gradYear: "27",
        linkedIn: "http://example.com",
        resumeLink: "javascript:alert(1)",
      }),
    ).toEqual([
      "Name is required.",
      "Graduation year must be a four-digit year.",
      "LinkedIn link must be a valid HTTPS URL.",
      "Resume link must be a valid HTTPS URL.",
    ]);
  });
  it.each(["202", "20277", "20a7", "2027 "])("rejects malformed year %s", (gradYear) => {
    expect(validateProfile({ name: "Alex", class: "Alpha", gradYear })).toContain(
      "Graduation year must be a four-digit year.",
    );
  });
  it("accepts a four-digit year and HTTPS links", () => {
    expect(
      validateProfile({
        name: "Alex",
        class: "Alpha",
        gradYear: "2027",
        linkedIn: "https://linkedin.com/in/alex",
        resumeLink: "https://example.com/resume.pdf",
      }),
    ).toEqual([]);
  });
});

describe("major validation", () => {
  it("only accepts majors from the list", () => {
    expect(validateProfile({ name: "Alex", class: "", major: "Computer Science" })).toEqual([]);
    expect(
      validateProfile({ name: "Alex", class: "", major: "Underwater Basket Weaving" }),
    ).toEqual(["Choose a major from the list."]);
    expect(validateProfile({ name: "Alex", class: "", major: "" })).toEqual([]);
  });
  it("snaps a major to its canonical spelling", () => {
    expect(
      normalizeProfile({ name: "Alex", class: "Alpha", major: " computer SCIENCE " }).major,
    ).toBe("Computer Science");
  });
});

describe("custom major (Other)", () => {
  const base = { name: "Alex", class: "" };

  it("requires text when Other is selected", () => {
    for (const major of ["", "   "]) {
      expect(validateProfile({ ...base, major }, { majorOther: true })).toEqual([
        "Enter your major",
      ]);
    }
  });
  it("accepts a typed-in major that isn't in the list", () => {
    expect(validateProfile({ ...base, major: "Mechatronics" }, { majorOther: true })).toEqual([]);
  });
  it("limits the typed-in major's length", () => {
    expect(validateProfile({ ...base, major: "x".repeat(101) }, { majorOther: true })).toEqual([
      "Major must be 100 characters or fewer.",
    ]);
  });
  it("keeps the casing of a typed-in major and tidies whitespace", () => {
    expect(
      normalizeProfile(
        { ...base, class: "Alpha", major: "  AI   and Robotics " },
        { majorOther: true },
      ).major,
    ).toBe("AI and Robotics");
  });
  it("still snaps a typed-in major that matches a listed one", () => {
    expect(
      normalizeProfile({ ...base, class: "Alpha", major: "computer science" }, { majorOther: true })
        .major,
    ).toBe("Computer Science");
  });
  it("still requires a listed major when Other is not selected", () => {
    expect(validateProfile({ ...base, major: "Mechatronics" })).toEqual([
      "Choose a major from the list.",
    ]);
  });
  it("detects saved majors that are not in the list", () => {
    expect(isCustomMajor("Mechatronics")).toBe(true);
    expect(isCustomMajor("computer science")).toBe(false);
    expect(isCustomMajor("")).toBe(false);
    expect(isCustomMajor(undefined)).toBe(false);
  });
});
