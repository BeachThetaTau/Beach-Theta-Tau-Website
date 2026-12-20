/**
 * Browser-safe CSV -> deliberation candidate parser.
 *
 * Mirrors the behavior of `scripts/migrate-deliberations.ts` so the admin
 * drop-box and the CLI produce the same documents:
 *  - rows are grouped by (lowercased) email, which becomes the document ID
 *  - repeated rows for the same person merge their events
 *  - blank cells never overwrite non-blank ones
 *  - Google Drive share links are reduced to their file ID
 */

export interface ParsedCandidate {
  /** Lowercased email; used as the Firestore document ID. */
  id: string;
  name: string;
  major: string;
  gradYear: string;
  /** Google Drive file ID (not a full URL). */
  image: string;
  events: string[];
}

export type CandidateField = "email" | "name" | "major" | "gradYear" | "image" | "event";

export interface CandidateCsvResult {
  candidates: ParsedCandidate[];
  totalRows: number;
  /** 1-based spreadsheet row numbers (header is row 1) that had no valid email. */
  skippedRows: number[];
  /** Which CSV header was matched to each field (undefined = not found). */
  detectedColumns: Record<CandidateField, string | undefined>;
}

const FIELD_ALIASES: Record<CandidateField, string[]> = {
  email: ["email", "e-mail", "mail"],
  event: ["event", "session", "night", "check-in", "checkin"],
  image: ["photo", "image", "picture", "headshot", "drive"],
  gradYear: ["grad", "graduation", "year", "class"],
  major: ["major"],
  name: ["full name", "name", "candidate"],
};

// Claim order matters: more specific columns claim their header first so that,
// e.g., "Event Name" is not mistaken for the candidate's name.
const CLAIM_ORDER: CandidateField[] = ["email", "event", "image", "gradYear", "major", "name"];

/** RFC 4180 CSV parser: quoted fields, escaped quotes, multiline cells, CR/LF/CRLF. */
export function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const endRow = () => {
    row.push(field.trim());
    field = "";
    if (row.some((value) => value.length > 0)) rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        field += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      row.push(field.trim());
      field = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") i += 1;
      endRow();
    } else {
      field += char;
    }
  }
  endRow();

  return rows;
}

export function cleanString(value?: string | null): string {
  return value ? value.trim().replace(/\s+/g, " ") : "";
}

export function normalizeEmail(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim().toLowerCase();
  // Same loose check as the CLI, plus: no whitespace and a dot after the @.
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : null;
}

/** Extracts a Google Drive file ID from a share URL, or returns the input as-is. */
export function extractDriveId(value?: string | null): string {
  if (!value) return "";
  const trimmed = value.trim();

  const pathMatch = trimmed.match(/\/d\/([^/?#]+)/);
  if (pathMatch?.[1]) return pathMatch[1];

  try {
    const id = new URL(trimmed).searchParams.get("id");
    if (id) return id.trim();
  } catch {
    // Not a URL; fall through and treat it as a raw ID.
  }

  return trimmed;
}

function findColumns(headers: string[]): Record<CandidateField, number> {
  const normalized = headers.map((header) => header.trim().toLowerCase());
  const claimed = new Set<number>();
  const result = {} as Record<CandidateField, number>;

  for (const field of CLAIM_ORDER) {
    const aliases = FIELD_ALIASES[field];
    let index = -1;

    for (const alias of aliases) {
      index = normalized.findIndex((header, i) => !claimed.has(i) && header === alias);
      if (index >= 0) break;
    }
    if (index < 0) {
      for (const alias of aliases) {
        index = normalized.findIndex((header, i) => !claimed.has(i) && header.includes(alias));
        if (index >= 0) break;
      }
    }

    result[field] = index;
    if (index >= 0) claimed.add(index);
  }

  return result;
}

export function parseCandidateCsv(text: string): CandidateCsvResult {
  const rows = parseCsv(text);
  const headers = rows[0] ?? [];
  const columns = findColumns(headers);

  const detectedColumns = Object.fromEntries(
    CLAIM_ORDER.map((field) => [field, columns[field] >= 0 ? headers[columns[field]] : undefined]),
  ) as Record<CandidateField, string | undefined>;

  const byEmail = new Map<string, ParsedCandidate>();
  const skippedRows: number[] = [];
  const dataRows = rows.slice(1);

  // Row numbers are for the person's spreadsheet, so they're offset by the header.
  // (Blank lines are dropped by the parser, so this can drift on files with them;
  // it's only used to help locate problems, not for any logic.)
  dataRows.forEach((row, rowIndex) => {
    const cell = (field: CandidateField) =>
      columns[field] >= 0 ? (row[columns[field]] ?? "") : "";

    const email = normalizeEmail(cell("email"));
    if (!email) {
      skippedRows.push(rowIndex + 2);
      return;
    }

    const candidate = byEmail.get(email) ?? {
      id: email,
      name: "",
      major: "",
      gradYear: "",
      image: "",
      events: [],
    };

    const name = cleanString(cell("name"));
    const major = cleanString(cell("major"));
    const gradYear = cleanString(cell("gradYear"));
    const image = extractDriveId(cell("image"));
    const event = cleanString(cell("event"));

    // Prefer the longer name (e.g. "Jon Smith" over "Jon") when a person appears twice.
    if (name && name.length > candidate.name.length) candidate.name = name;
    if (major) candidate.major = major;
    if (gradYear) candidate.gradYear = gradYear;
    if (image) candidate.image = image;
    if (event && !candidate.events.includes(event)) candidate.events.push(event);

    byEmail.set(email, candidate);
  });

  return {
    candidates: [...byEmail.values()].sort((a, b) =>
      (a.name || a.id).localeCompare(b.name || b.id),
    ),
    totalRows: dataRows.length,
    skippedRows,
    detectedColumns,
  };
}

export const CANDIDATE_CSV_TEMPLATE =
  "Name,Email,Major,Grad Year,Photo,Event\n" +
  "Jane Doe,jane.doe@student.csulb.edu,Mechanical Engineering,2028,https://drive.google.com/file/d/EXAMPLE_FILE_ID/view,Rush Night 1\n" +
  "Jane Doe,jane.doe@student.csulb.edu,Mechanical Engineering,2028,https://drive.google.com/file/d/EXAMPLE_FILE_ID/view,Rush Night 2\n" +
  "John Smith,john.smith@student.csulb.edu,Civil Engineering,2029,https://drive.google.com/file/d/EXAMPLE_FILE_ID_2/view,Rush Night 2\n";
