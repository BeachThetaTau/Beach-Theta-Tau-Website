import { useCallback, useEffect, useState, type ChangeEvent, type DragEvent } from "react";
import { LuFileSpreadsheet, LuUpload, LuUsers, LuX } from "react-icons/lu";
import { importCandidates, listCandidates } from "../../api/deliberations.repository";
import {
  CANDIDATE_CSV_TEMPLATE,
  parseCandidateCsv,
  type CandidateCsvResult,
} from "../../lib/candidate-csv";

interface CandidateImportProps {
  /** Called after profiles are written, so parents can refresh anything that lists them. */
  onImported?: () => void;
}

type Status = { type: "success" | "error"; message: string } | null;

const PREVIEW_ROWS = 8;

export function CandidateImport({ onImported }: CandidateImportProps) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<CandidateCsvResult | null>(null);
  const [existingIds, setExistingIds] = useState<Set<string>>(new Set());
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ written: number; total: number } | null>(null);
  const [status, setStatus] = useState<Status>(null);

  const reset = useCallback(() => {
    setFileName(null);
    setParsed(null);
    setExistingIds(new Set());
    setProgress(null);
  }, []);

  // Look up who already exists so the preview can say "12 new, 3 will be updated".
  useEffect(() => {
    if (!parsed) return;
    let cancelled = false;
    listCandidates()
      .then((existing) => {
        if (!cancelled) setExistingIds(new Set(existing.map((candidate) => candidate.id)));
      })
      .catch(() => {
        // Non-critical: the preview just won't split new vs. existing.
      });
    return () => {
      cancelled = true;
    };
  }, [parsed]);

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    setStatus(null);

    if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") {
      reset();
      setStatus({
        type: "error",
        message: "That doesn't look like a CSV file. Export your sheet as .csv and try again.",
      });
      return;
    }

    try {
      const result = parseCandidateCsv(await file.text());
      if (result.detectedColumns.email === undefined) {
        reset();
        setStatus({
          type: "error",
          message:
            "Couldn't find an email column. The first row must be a header row that includes a column named “Email”.",
        });
        return;
      }
      if (result.candidates.length === 0) {
        reset();
        setStatus({
          type: "error",
          message: "No rows with a valid email were found in that file.",
        });
        return;
      }
      setFileName(file.name);
      setParsed(result);
    } catch {
      reset();
      setStatus({ type: "error", message: "Couldn't read that file. Please try again." });
    }
  };

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    void loadFile(event.target.files?.[0]);
    event.target.value = ""; // allow re-selecting the same file
  };

  const onDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDragging(false);
    if (importing) return;
    void loadFile(event.dataTransfer.files?.[0]);
  };

  const submit = async () => {
    if (!parsed || importing) return;
    setImporting(true);
    setStatus(null);
    setProgress({ written: 0, total: parsed.candidates.length });
    try {
      const { created, updated } = await importCandidates(parsed.candidates, (written, total) =>
        setProgress({ written, total }),
      );
      const parts = [
        created ? `created ${created} new ${created === 1 ? "profile" : "profiles"}` : null,
        updated ? `updated ${updated} existing ${updated === 1 ? "profile" : "profiles"}` : null,
      ].filter(Boolean);
      setStatus({
        type: "success",
        message: `Done! Successfully ${parts.join(" and ")}.`,
      });
      reset();
      onImported?.();
    } catch (error) {
      setStatus({
        type: "error",
        message:
          error instanceof Error
            ? `Import failed: ${error.message}`
            : "Import failed. Some profiles may have been saved; re-importing is safe.",
      });
    } finally {
      setImporting(false);
    }
  };

  const downloadTemplate = () => {
    const url = URL.createObjectURL(new Blob([CANDIDATE_CSV_TEMPLATE], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "delibs-candidates-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const newCount = parsed ? parsed.candidates.filter((c) => !existingIds.has(c.id)).length : 0;
  const updateCount = parsed ? parsed.candidates.length - newCount : 0;
  const missingNames = parsed ? parsed.candidates.filter((c) => !c.name).length : 0;
  const missingFields = parsed
    ? (["name", "major", "gradYear", "image", "event"] as const).filter(
        (field) => parsed.detectedColumns[field] === undefined,
      )
    : [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-4">
          <span
            className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-maroon/10 text-maroon"
            aria-hidden="true"
          >
            <LuUsers size={22} />
          </span>
          <div>
            <h3 className="subsection-title">Import candidates</h3>
            <p className="mt-1 max-w-md text-sm text-muted">
              Drop in a CSV of candidates to create all their deliberation profiles at once.
              Re-importing is safe: existing profiles are merged, never wiped.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={downloadTemplate}
          className="text-sm font-semibold text-maroon underline hover:opacity-80"
        >
          Download CSV template
        </button>
      </div>

      {!parsed && (
        <label
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors focus-within:ring-2 focus-within:ring-maroon ${
            dragging
              ? "border-maroon bg-maroon/10"
              : "border-line bg-surface-soft hover:border-maroon hover:bg-maroon/5"
          }`}
        >
          <LuUpload size={28} className="text-maroon" aria-hidden="true" />
          <span className="text-sm font-semibold text-ink">
            Drop your CSV here, or click to browse
          </span>
          <span className="text-xs text-muted">
            Needs a header row with an Email column. Name, Major, Grad Year, Photo, and Event are
            picked up automatically.
          </span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            aria-label="Upload candidates CSV file"
            onChange={onInputChange}
          />
        </label>
      )}

      {parsed && (
        <div className="rounded-xl border border-line bg-surface-soft p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <LuFileSpreadsheet className="text-maroon" aria-hidden="true" />
              <span>{fileName}</span>
            </div>
            <button
              type="button"
              onClick={reset}
              disabled={importing}
              className="inline-flex items-center gap-1 text-xs font-semibold text-muted underline hover:opacity-80 disabled:opacity-50"
            >
              <LuX aria-hidden="true" /> Choose a different file
            </button>
          </div>

          <p className="mt-3 text-sm text-ink">
            Found <strong>{parsed.candidates.length}</strong> unique{" "}
            {parsed.candidates.length === 1 ? "candidate" : "candidates"} in {parsed.totalRows}{" "}
            {parsed.totalRows === 1 ? "row" : "rows"}
            {existingIds.size > 0 && (
              <>
                {" "}
                (<strong>{newCount}</strong> new, <strong>{updateCount}</strong> already exist and
                will be merged)
              </>
            )}
            .
          </p>

          {(parsed.skippedRows.length > 0 || missingNames > 0 || missingFields.length > 0) && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-800">
              {parsed.skippedRows.length > 0 && (
                <li>
                  {parsed.skippedRows.length}{" "}
                  {parsed.skippedRows.length === 1 ? "row was" : "rows were"} skipped for a missing
                  or invalid email (row {parsed.skippedRows.slice(0, 10).join(", ")}
                  {parsed.skippedRows.length > 10 ? ", …" : ""}).
                </li>
              )}
              {missingNames > 0 && (
                <li>
                  {missingNames} {missingNames === 1 ? "candidate has" : "candidates have"} no name;
                  new profiles will use the part of their email before the @.
                </li>
              )}
              {missingFields.length > 0 && (
                <li>No column found for: {missingFields.join(", ")}.</li>
              )}
            </ul>
          )}

          <div className="mt-3 overflow-x-auto rounded-lg border border-line bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted-surface text-ink">
                <tr>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Major</th>
                  <th className="px-3 py-2">Grad</th>
                  <th className="px-3 py-2">Photo</th>
                  <th className="px-3 py-2">Events</th>
                </tr>
              </thead>
              <tbody>
                {parsed.candidates.slice(0, PREVIEW_ROWS).map((candidate) => (
                  <tr key={candidate.id} className="border-t border-line">
                    <td className="px-3 py-2 font-medium">{candidate.name || "—"}</td>
                    <td className="px-3 py-2">{candidate.id}</td>
                    <td className="px-3 py-2">{candidate.major || "—"}</td>
                    <td className="px-3 py-2">{candidate.gradYear || "—"}</td>
                    <td className="px-3 py-2">{candidate.image ? "✓" : "—"}</td>
                    <td className="px-3 py-2">{candidate.events.join(", ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {parsed.candidates.length > PREVIEW_ROWS && (
              <p className="border-t border-line px-3 py-2 text-xs text-muted">
                …and {parsed.candidates.length - PREVIEW_ROWS} more
              </p>
            )}
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => void submit()}
              disabled={importing}
              className="inline-flex items-center gap-2 rounded-full bg-maroon px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-maroon-dark disabled:cursor-not-allowed disabled:opacity-60"
            >
              {importing
                ? progress
                  ? `Creating… (${progress.written}/${progress.total})`
                  : "Creating…"
                : `Create ${parsed.candidates.length} ${parsed.candidates.length === 1 ? "profile" : "profiles"}`}
            </button>
          </div>
        </div>
      )}

      {status && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border p-4 text-sm font-medium ${
            status.type === "success"
              ? "border-green-200 bg-green-50 text-green-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
          role="alert"
        >
          <span>{status.message}</span>
          <button
            type="button"
            onClick={() => setStatus(null)}
            className="text-xs font-semibold underline hover:opacity-80"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}

export default CandidateImport;
