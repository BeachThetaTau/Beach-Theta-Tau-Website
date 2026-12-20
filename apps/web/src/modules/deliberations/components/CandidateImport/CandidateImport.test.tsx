import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CandidateImport } from "./CandidateImport";
import * as repository from "../../api/deliberations.repository";

vi.mock("../../api/deliberations.repository", () => ({
  importCandidates: vi.fn(),
  listCandidates: vi.fn(),
}));

const CSV = "Name,Email,Major\nAva Lee,ava@x.edu,CS\nJon Smith,jon@x.edu,EE\n";

function csvFile(contents = CSV, name = "candidates.csv") {
  return new File([contents], name, { type: "text/csv" });
}

describe("CandidateImport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(repository.listCandidates).mockResolvedValue([{ id: "ava@x.edu", name: "Ava Lee" }]);
  });

  it("previews a dropped/selected CSV and creates the profiles on click", async () => {
    const user = userEvent.setup();
    const onImported = vi.fn();
    vi.mocked(repository.importCandidates).mockResolvedValue({ created: 1, updated: 1 });

    render(<CandidateImport onImported={onImported} />);
    await user.upload(screen.getByLabelText(/upload candidates csv file/i), csvFile());

    expect(await screen.findByText("candidates.csv")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText(/unique candidates/i)).toHaveTextContent(
        /1 new, 1 already exist and will be merged/,
      ),
    );
    expect(screen.getByText("jon@x.edu")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /create 2 profiles/i }));

    expect(repository.importCandidates).toHaveBeenCalledTimes(1);
    expect(vi.mocked(repository.importCandidates).mock.calls[0]![0].map((c) => c.id)).toEqual([
      "ava@x.edu",
      "jon@x.edu",
    ]);
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "created 1 new profile and updated 1 existing profile",
      ),
    );
    expect(onImported).toHaveBeenCalled();
    // Back to the empty drop zone, ready for another file.
    expect(screen.getByLabelText(/upload candidates csv file/i)).toBeInTheDocument();
  });

  it("rejects non-CSV files", async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<CandidateImport />);
    await user.upload(
      screen.getByLabelText(/upload candidates csv file/i),
      new File(["x"], "photo.png", { type: "image/png" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(/doesn't look like a csv/i);
    expect(repository.importCandidates).not.toHaveBeenCalled();
  });

  it("explains when there is no email column", async () => {
    const user = userEvent.setup();
    render(<CandidateImport />);
    await user.upload(
      screen.getByLabelText(/upload candidates csv file/i),
      csvFile("Name,Major\nAva,CS\n"),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't find an email column/i);
  });

  it("shows an error and keeps the preview when the import fails", async () => {
    const user = userEvent.setup();
    vi.mocked(repository.importCandidates).mockRejectedValue(new Error("Permission denied"));

    render(<CandidateImport />);
    await user.upload(screen.getByLabelText(/upload candidates csv file/i), csvFile());
    await user.click(await screen.findByRole("button", { name: /create 2 profiles/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Import failed: Permission denied");
    // Still there so they can retry.
    expect(screen.getByRole("button", { name: /create 2 profiles/i })).toBeEnabled();
  });
});
