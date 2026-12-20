import { describe, expect, it } from "vitest";
import { extractDriveId, normalizeEmail, parseCandidateCsv, parseCsv } from "./candidate-csv";

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, multiline cells, CRLF and a BOM", () => {
    const rows = parseCsv('\uFEFFa,b\r\n"x, y","say ""hi"""\r\n"line1\nline2",z\r\n');
    expect(rows).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"'],
      ["line1\nline2", "z"],
    ]);
  });

  it("skips blank rows", () => {
    expect(parseCsv("a,b\n\n,\n1,2\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});

describe("helpers", () => {
  it("normalizes and validates emails", () => {
    expect(normalizeEmail("  Jane.Doe@CSULB.edu ")).toBe("jane.doe@csulb.edu");
    expect(normalizeEmail("not an email")).toBeNull();
    expect(normalizeEmail("a@b")).toBeNull();
    expect(normalizeEmail("")).toBeNull();
  });

  it("extracts Drive file IDs from the common link shapes", () => {
    expect(extractDriveId("https://drive.google.com/file/d/abc123/view?usp=sharing")).toBe(
      "abc123",
    );
    expect(extractDriveId("https://drive.google.com/open?id=xyz789")).toBe("xyz789");
    expect(extractDriveId("rawId_42")).toBe("rawId_42");
    expect(extractDriveId("")).toBe("");
  });
});

describe("parseCandidateCsv", () => {
  const csv = [
    "Timestamp,Full Name,Email Address,Major,Expected Graduation Year,Upload a headshot,Event",
    "1/1/2026,Jon,JON@x.edu,Computer Science,2028,https://drive.google.com/file/d/IMG1/view,Rush Night 1",
    "1/2/2026,Jon Smith,jon@x.edu,,,,Rush Night 2",
    "1/2/2026,Ava Lee,ava@x.edu,Civil Eng,2027,,Rush Night 1",
    "1/2/2026,No Email,,Mech,2027,,Rush Night 1",
    "1/3/2026,Bad,not-an-email,Mech,2027,,Rush Night 1",
    "1/3/2026,Ava Lee,ava@x.edu,,,,Rush Night 1",
  ].join("\n");

  it("groups by email, merges events, keeps the longer name, never lets blanks overwrite", () => {
    const { candidates, totalRows, skippedRows } = parseCandidateCsv(csv);

    expect(totalRows).toBe(6);
    expect(skippedRows).toEqual([5, 6]);
    expect(candidates.map((c) => c.id)).toEqual(["ava@x.edu", "jon@x.edu"]);

    const jon = candidates.find((c) => c.id === "jon@x.edu")!;
    expect(jon).toEqual({
      id: "jon@x.edu",
      name: "Jon Smith",
      major: "Computer Science",
      gradYear: "2028",
      image: "IMG1",
      events: ["Rush Night 1", "Rush Night 2"],
    });

    // Duplicate event for the same person is not repeated.
    expect(candidates.find((c) => c.id === "ava@x.edu")!.events).toEqual(["Rush Night 1"]);
  });

  it("does not mistake an 'Event Name' column for the candidate name", () => {
    const result = parseCandidateCsv("Event Name,Name,Email\nRush 1,Ava,ava@x.edu\n");
    expect(result.detectedColumns.name).toBe("Name");
    expect(result.detectedColumns.event).toBe("Event Name");
    expect(result.candidates[0]).toMatchObject({ name: "Ava", events: ["Rush 1"] });
  });

  it("reports an undetected email column", () => {
    const result = parseCandidateCsv("Name,Major\nAva,CS\n");
    expect(result.detectedColumns.email).toBeUndefined();
    expect(result.candidates).toEqual([]);
  });
});
