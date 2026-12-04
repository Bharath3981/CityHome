import { fireEvent, render, screen } from "@testing-library/react";
import { Providers } from "@/store/providers";
import { AdminCatalog } from "./catalog";

const sent: string[] = [];
beforeEach(() => {
  sent.length = 0;
  global.fetch = jest.fn(async (input: Request) => {
    const url = new URL(input.url);
    if (url.pathname.endsWith("/imports")) sent.push(`${url.search} ${input.headers.get("content-type")}`);
    const body = url.pathname.endsWith("/imports") ? { rows: 1, applied: url.search.includes("false"), errors: [] } : { products: [] };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
});

it("imports only the text that was checked", async () => {
  render(<AdminCatalog />, { wrapper: Providers });
  const text = screen.getByRole("textbox", { name: /CSV/ });
  const go = screen.getByRole("button", { name: "Import" });
  expect(go).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Check" }));
  expect(await screen.findByText(/1 rows are fine/)).toBeInTheDocument();
  expect(go).toBeEnabled();
  fireEvent.change(text, { target: { value: "changed" } });
  expect(go).toBeDisabled();
  expect(sent).toEqual(["?dryRun=true text/csv"]);
});
