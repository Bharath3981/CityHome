import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Providers } from "@/store/providers";
import { CheckoutForm } from "./checkout-form";

const push = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const cart = { lines: [{ sku: "A-1", quantity: 1, name: "Test Sofa", color: "Navy" }], count: 1, subtotalMinor: 80000, currency: "USD" };
const quote = { lines: [], subtotalMinor: 80000, deliveryMinor: 4900, taxMinor: 5600, totalMinor: 90500, currency: "USD", date: "2026-12-08" };

it("sends the total that was shown, and the same Idempotency-Key when the same order is tried again", async () => {
  const sent: { key: string | null; body: unknown }[] = [];
  global.fetch = jest.fn(async (input: Request) => {
    const path = new URL(input.url).pathname;
    const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (path === "/api/v1/auth/me") return reply(401, { code: "NOT_LOGGED_IN" });
    if (path === "/api/v1/cart") return reply(200, cart);
    if (path === "/api/v1/checkout/quote") return reply(200, quote);
    sent.push({ key: input.headers.get("idempotency-key"), body: await input.json() });
    return sent.length === 1 ? reply(503, { message: "Try again." }) : reply(201, { number: 12 });
  }) as unknown as typeof fetch;
  Object.defineProperty(global.crypto, "randomUUID", { value: () => "key-for-this-test-0001", configurable: true });

  render(<CheckoutForm />, { wrapper: Providers });
  const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  await screen.findByLabelText("Email");
  type("Email", "buyer@example.test");
  type("Full name", "Test Buyer");
  type("Address", "1 Test Street");
  type("City", "Sunrise");
  type(/^State/, "FL");
  type("ZIP code", "33321");
  type("Phone", "555-010-0000");

  const button = await screen.findByRole("button", { name: "Place order, $905.00" });
  fireEvent.click(button);
  expect(await screen.findByText("Try again.")).toBeInTheDocument();
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(() => expect(push).toHaveBeenCalledWith("/orders/12"));

  expect(sent.map((s) => s.key)).toEqual(["key-for-this-test-0001", "key-for-this-test-0001"]);
  expect(sent[0]!.body).toMatchObject({ expectedTotalMinor: 90500, address: { postalCode: "33321" } });
});
