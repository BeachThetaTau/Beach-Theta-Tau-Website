import type { EditableMemberProfile } from "@beach-theta-tau/contracts";
import { isHttpsUrl } from "@/shared/lib/urls";
import { findOption } from "@/shared/ui/Combobox/filter-options";
import { MAJOR_OPTIONS } from "../data/majors";

export const profileFields: Array<keyof EditableMemberProfile> = [
  "name",
  "major",
  "class",
  "gradYear",
  "linkedIn",
  "resumeLink",
];

export const MAJOR_MAX_LENGTH = 100;

export interface ProfileOptions {
  /** True when the member chose "Other" and typed their own major. */
  majorOther?: boolean;
}

/** A saved major that isn't one of the listed options (typed in via "Other"). */
export function isCustomMajor(major: string | undefined): boolean {
  return Boolean(major?.trim()) && !findOption(MAJOR_OPTIONS, major as string);
}

function titleCase(value: string) {
  return value
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

export function normalizeProfile(
  data: EditableMemberProfile,
  { majorOther = false }: ProfileOptions = {},
): EditableMemberProfile {
  const normalized = Object.fromEntries(
    Object.entries(data).map(([key, rawValue]) => [
      key,
      typeof rawValue === "string" ? rawValue.trim() : rawValue,
    ]),
  ) as unknown as EditableMemberProfile;

  if (normalized.class.toLowerCase().endsWith(" class")) {
    normalized.class = normalized.class.slice(0, -" class".length).trim();
  }
  if (normalized.major?.toLowerCase().endsWith(" engineer")) {
    normalized.major = `${normalized.major.slice(0, -" engineer".length).trim()} engineering`;
  }

  normalized.class = titleCase(normalized.class);
  if (normalized.major) {
    const listed = findOption(MAJOR_OPTIONS, normalized.major)?.value;
    // A typed-in major keeps the casing the member used; only spacing is cleaned up.
    normalized.major =
      listed ?? (majorOther ? normalized.major.replace(/\s+/g, " ") : titleCase(normalized.major));
  }
  return normalized;
}

export function validateProfile(
  data: EditableMemberProfile,
  { majorOther = false }: ProfileOptions = {},
): string[] {
  const errors: string[] = [];
  if (!data.name.trim()) errors.push("Name is required.");
  if (majorOther) {
    const major = data.major?.trim() ?? "";
    if (!major) errors.push("Enter your major");
    else if (major.length > MAJOR_MAX_LENGTH) {
      errors.push(`Major must be ${MAJOR_MAX_LENGTH} characters or fewer.`);
    }
  } else if (data.major && !findOption(MAJOR_OPTIONS, data.major)) {
    errors.push("Choose a major from the list.");
  }
  if (data.gradYear && !/^\d{4}$/.test(data.gradYear)) {
    errors.push("Graduation year must be a four-digit year.");
  }
  if (data.linkedIn && !isHttpsUrl(data.linkedIn)) {
    errors.push("LinkedIn link must be a valid HTTPS URL.");
  }
  if (data.resumeLink && !isHttpsUrl(data.resumeLink)) {
    errors.push("Resume link must be a valid HTTPS URL.");
  }
  return errors;
}
