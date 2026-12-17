import { render, screen } from "@testing-library/react";

import { WarningNotice } from "../WarningNotice";

describe("WarningNotice", () => {
  it("renders the message", () => {
    render(<WarningNotice message="Losing this password means losing your secrets" />);

    expect(screen.getByText("Losing this password means losing your secrets")).toBeInTheDocument();
  });

  it("renders the warning icon", () => {
    const { container } = render(<WarningNotice message="Warning" />);

    expect(container.querySelector("svg")).toBeInTheDocument();
  });
});
