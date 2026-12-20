import type { EditableMemberProfile } from "@beach-theta-tau/contracts";
import { Combobox } from "@/shared/ui/Combobox/Combobox";
import { MAJOR_DROPDOWN_OPTIONS, OTHER_MAJOR } from "../../data/majors";
import { MAJOR_MAX_LENGTH, profileFields } from "../../schemas/profile.schema";

interface ProfileFormProps {
  values: EditableMemberProfile;
  errors: string[];
  saving: boolean;
  /** Whether "Other" is selected for major, so `values.major` is typed-in text. */
  majorOther: boolean;
  onMajorOtherChange: (majorOther: boolean) => void;
  onChange: (field: keyof EditableMemberProfile, value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

const inputClassName =
  "w-full rounded-md border border-line bg-white px-3 py-2.5 text-base text-text outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/30";

const labels: Record<keyof EditableMemberProfile, string> = {
  name: "Name",
  major: "Major",
  class: "Class",
  gradYear: "Graduation Year",
  linkedIn: "LinkedIn",
  resumeLink: "Resume Link",
};

export function ProfileForm({
  values,
  errors,
  saving,
  majorOther,
  onMajorOtherChange,
  onChange,
  onSave,
  onCancel,
}: ProfileFormProps) {
  const handleMajorSelect = (selected: string) => {
    if (selected === OTHER_MAJOR) {
      // Start the typed-in major empty unless they were already entering one.
      if (!majorOther) onChange("major", "");
      onMajorOtherChange(true);
    } else {
      onMajorOtherChange(false);
      onChange("major", selected);
    }
  };

  const majorMissing = majorOther && errors.includes("Enter your major");

  return (
    <div className="flex flex-col gap-4">
      {profileFields.map((field) => (
        <div key={field} className="flex flex-col gap-1">
          <label className="text-sm font-semibold text-ink" htmlFor={`profile-${field}`}>
            {labels[field]}
          </label>
          {field === "major" ? (
            <Combobox
              id={`profile-${field}`}
              value={majorOther ? OTHER_MAJOR : (values.major ?? "")}
              options={MAJOR_DROPDOWN_OPTIONS}
              placeholder="Select your major"
              onChange={handleMajorSelect}
            />
          ) : (
            <input
              id={`profile-${field}`}
              type="text"
              className={inputClassName}
              value={values[field] ?? ""}
              onChange={(event) => onChange(field, event.target.value)}
            />
          )}
          {field === "major" && majorOther && (
            <div className="mt-2 flex flex-col gap-1">
              <label className="text-sm font-semibold text-ink" htmlFor="profile-major-other">
                Enter your major
              </label>
              <input
                id="profile-major-other"
                type="text"
                maxLength={MAJOR_MAX_LENGTH}
                autoComplete="off"
                className={`${inputClassName} aria-[invalid=true]:border-red-500`}
                value={values.major ?? ""}
                aria-invalid={majorMissing || undefined}
                onChange={(event) => onChange("major", event.target.value)}
              />
            </div>
          )}
        </div>
      ))}

      {errors.length > 0 && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3">
          {errors.map((message) => (
            <p className="text-sm text-red-700" key={message}>
              {message}
            </p>
          ))}
        </div>
      )}

      <div className="flex gap-3 pt-2">
        <button
          className="rounded-full bg-brand px-6 py-2.5 font-semibold text-white transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60"
          type="button"
          onClick={onSave}
          disabled={saving}
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button
          className="rounded-full border-2 border-brand bg-white px-6 py-2.5 font-semibold text-brand transition-colors hover:bg-surface-soft disabled:opacity-60"
          type="button"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
