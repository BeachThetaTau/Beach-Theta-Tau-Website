import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EditableMemberProfile } from "@beach-theta-tau/contracts";
import { describe, expect, it, vi } from "vitest";
import { normalizeProfile, validateProfile } from "../../schemas/profile.schema";
import { ProfileForm } from "./ProfileForm";

function Harness({
  initial,
  onSave,
}: {
  initial: EditableMemberProfile;
  onSave: (v: EditableMemberProfile) => void;
}) {
  const [values, setValues] = useState(initial);
  const [majorOther, setMajorOther] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  return (
    <ProfileForm
      values={values}
      errors={errors}
      saving={false}
      majorOther={majorOther}
      onMajorOtherChange={setMajorOther}
      onChange={(field, value) => setValues((current) => ({ ...current, [field]: value }))}
      onCancel={() => {}}
      onSave={() => {
        const normalized = normalizeProfile(values, { majorOther });
        const next = validateProfile(normalized, { majorOther });
        setErrors(next);
        if (!next.length) onSave(normalized);
      }}
    />
  );
}

const initial: EditableMemberProfile = { name: "Alex", class: "Alpha", major: "Computer Science" };
const majorInput = () => screen.getByRole("combobox", { name: "Major" });

describe("ProfileForm custom major", () => {
  it("lists Other last and only shows the text field after selecting it", async () => {
    const user = userEvent.setup();
    render(<Harness initial={initial} onSave={vi.fn()} />);
    expect(screen.queryByLabelText("Enter your major")).not.toBeInTheDocument();

    await user.click(majorInput());
    const options = screen.getAllByRole("option");
    expect(options[options.length - 1]).toHaveTextContent("Other");

    await user.click(screen.getByRole("option", { name: "Other" }));
    expect(screen.getByLabelText("Enter your major")).toHaveValue("");
  });

  it.each(["", "   "])("blocks submission with an empty Other field (%j)", async (text) => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<Harness initial={initial} onSave={onSave} />);
    await user.click(majorInput());
    await user.click(screen.getByRole("option", { name: "Other" }));
    if (text) await user.type(screen.getByLabelText("Enter your major"), text);
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter your major");
    expect(onSave).not.toHaveBeenCalled();
  });

  it("saves the typed-in text as the major", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<Harness initial={initial} onSave={onSave} />);
    await user.click(majorInput());
    await user.click(screen.getByRole("option", { name: "Other" }));
    await user.type(screen.getByLabelText("Enter your major"), "Mechatronics");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ major: "Mechatronics" }));
  });

  it("hides the field and saves the listed major after switching away from Other", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<Harness initial={initial} onSave={onSave} />);
    await user.click(majorInput());
    await user.click(screen.getByRole("option", { name: "Other" }));
    await user.type(screen.getByLabelText("Enter your major"), "Mechatronics");

    await user.click(majorInput());
    await user.click(screen.getByRole("option", { name: "Civil Engineering" }));
    expect(screen.queryByLabelText("Enter your major")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ major: "Civil Engineering" }));
  });
});
