import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AccountView } from "@/components/account-view";
import { CartView } from "@/components/cart-view";
import { safeReturnTo } from "@/lib/return-to";
import type { Cart } from "@/lib/types";
import { Providers } from "./providers";

const line = { sku: "A-1", quantity: 1, name: "Test Sofa", color: "Navy", productNumber: 7, slug: "test-sofa", image: null, unitPriceMinor: 80000, lineTotalMinor: 80000, available: true };
const cart = (quantity: number): Cart => ({ lines: [{ ...line, quantity, lineTotalMinor: 80000 * quantity }], count: quantity, subtotalMinor: 80000 * quantity, currency: "USD" });

// A pretend API: answers by "METHOD /path" and records what was asked.
function fakeApi(answer: (call: string) => [number, unknown]) {
  const calls: string[] = [];
  global.fetch = jest.fn(async (input: Request) => {
    const call = `${input.method} ${new URL(input.url).pathname}`;
    calls.push(call);
    const [status, body] = answer(call);
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return calls;
}

describe("cart page", () => {
  it("shows the new total after a quantity change, using the cart the API answered with", async () => {
    const calls = fakeApi((call) => [200, call.startsWith("PATCH") ? cart(3) : cart(1)]);
    render(<CartView />, { wrapper: Providers });
    fireEvent.change(await screen.findByRole("combobox"), { target: { value: "3" } });
    await waitFor(() => expect(screen.getAllByText("$2,400.00")).toHaveLength(2));
    expect(calls).toEqual(["GET /api/v1/cart", "PATCH /api/v1/cart/items/A-1"]);
  });
});

describe("an expired access token", () => {
  it("is refreshed once and the request is sent again", async () => {
    let refreshed = false;
    const calls = fakeApi((call) => {
      if (call === "POST /api/v1/auth/refresh") {
        refreshed = true;
        return [200, {}];
      }
      return refreshed ? [200, { user: { id: "1", name: "Asha", email: "a@example.test", role: "CUSTOMER" } }] : [401, { code: "TOKEN_EXPIRED" }];
    });
    render(<AccountView />, { wrapper: Providers });
    expect(await screen.findByText("Asha")).toBeInTheDocument();
    expect(calls.slice(0, 3)).toEqual(["GET /api/v1/auth/me", "POST /api/v1/auth/refresh", "GET /api/v1/auth/me"]);
    expect(calls.filter((c) => c.endsWith("/auth/refresh"))).toHaveLength(1);
  });

  it("treats a visitor without login as nobody, not as an error", async () => {
    fakeApi(() => [401, { code: "NOT_LOGGED_IN" }]);
    render(<AccountView />, { wrapper: Providers });
    expect(await screen.findByText("You are not logged in.", { exact: false })).toBeInTheDocument();
  });
});

describe("safeReturnTo", () => {
  it("keeps only paths on this site", () => {
    expect(safeReturnTo("/cart")).toBe("/cart");
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", undefined]) expect(safeReturnTo(bad)).toBe("/account");
  });
});
