import { render, screen } from "@testing-library/react";
import { ApiStatus } from "./api-status";

describe("ApiStatus", () => {
  it("says the API is connected", () => {
    render(<ApiStatus online />);
    expect(screen.getByRole("status")).toHaveTextContent("API connected");
  });

  it("says when it cannot be reached", () => {
    render(<ApiStatus online={false} />);
    expect(screen.getByRole("status")).toHaveTextContent("API is not reachable");
  });
});
