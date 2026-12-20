import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Combobox } from "./Combobox";

const options = [
  { value: "Computer Science", keywords: ["cs"] },
  { value: "Mechanical Engineering", keywords: ["me"] },
  { value: "Mathematics" },
];

function Harness({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="major">Major</label>
      <Combobox id="major" value={value} options={options} onChange={setValue} />
      <output data-testid="value">{value}</output>
      <button type="button">elsewhere</button>
    </>
  );
}

const committed = () => screen.getByTestId("value").textContent;

describe("Combobox", () => {
  it("opens the full list on focus and selects with a click", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("combobox", { name: "Major" }));
    expect(screen.getAllByRole("option")).toHaveLength(3);
    await user.click(screen.getByRole("option", { name: "Mathematics" }));
    expect(committed()).toBe("Mathematics");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveValue("Mathematics");
  });

  it("filters while typing, including by alias, and selects with the keyboard", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(screen.getByRole("combobox"), "cs");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Computer Science"]);
    await user.keyboard("{Enter}");
    expect(committed()).toBe("Computer Science");
  });

  it("navigates with arrow keys and closes with Escape without changing the value", async () => {
    const user = userEvent.setup();
    render(<Harness initial="Computer Science" />);
    await user.click(screen.getByRole("combobox"));
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(screen.getByRole("combobox")).toHaveAttribute(
      "aria-activedescendant",
      screen.getByRole("option", { name: "Mathematics" }).id,
    );
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(committed()).toBe("Computer Science");
  });

  it("discards free text that is not an option when focus leaves", async () => {
    const user = userEvent.setup();
    render(<Harness initial="Computer Science" />);
    const input = screen.getByRole("combobox");
    await user.clear(input);
    await user.type(input, "Underwater Basket Weaving");
    expect(screen.getByText(/no matches/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "elsewhere" }));
    expect(committed()).toBe("Computer Science");
    expect(input).toHaveValue("Computer Science");
  });

  it("accepts an exact typed label on blur and clears when emptied", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByRole("combobox");
    await user.type(input, "mathematics");
    await user.click(screen.getByRole("button", { name: "elsewhere" }));
    expect(committed()).toBe("Mathematics");
    await user.clear(input);
    await user.click(screen.getByRole("button", { name: "elsewhere" }));
    expect(committed()).toBe("");
  });
});
