import { fireEvent, render, screen } from "@testing-library/react";
import { Providers } from "@/store/providers";
import { OrderView } from "./order-view";

const confirmPayment = jest.fn(async () => ({ error: { message: "Your card was declined." } }));
jest.mock("@stripe/stripe-js/pure", () => ({ loadStripe: jest.fn(async () => null) }));
jest.mock("@stripe/react-stripe-js", () => ({
  Elements: ({ children }: { children: React.ReactNode }) => children,
  PaymentElement: () => <div>card fields</div>,
  useStripe: () => ({ confirmPayment }),
  useElements: () => ({}),
}));

const order = { number: 12, status: "PENDING_PAYMENT", fulfilment: "DELIVERY", email: "a@example.test", date: "2026-12-08", heldUntil: null, lines: [], returns: [], subtotalMinor: 80000, deliveryMinor: 4900, taxMinor: 5600, totalMinor: 90500, currency: "USD" };

function fakeApi(statuses: string[]) {
  global.fetch = jest.fn(async (input: Request) => {
    const path = new URL(input.url).pathname;
    const body = path.endsWith("/pay")
      ? { clientSecret: "pi_x_secret_y", publishableKey: "pk_test_x" }
      : { ...order, status: statuses.length > 1 ? statuses.shift() : statuses[0] };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
}

it("opens the payment fields on request and shows why a card was refused", async () => {
  fakeApi(["PENDING_PAYMENT"]);
  render(<OrderView number={12} />, { wrapper: Providers });
  fireEvent.click(await screen.findByRole("button", { name: "Pay now" }));
  fireEvent.click(await screen.findByRole("button", { name: "Pay $905.00" }));
  expect(await screen.findByText("Your card was declined.")).toBeInTheDocument();
  expect(confirmPayment).toHaveBeenCalledWith(expect.objectContaining({ confirmParams: { return_url: "http://localhost/orders/12" } }));
});

it("does not believe the browser's return: it waits until the server says confirmed", async () => {
  fakeApi(["PENDING_PAYMENT", "CONFIRMED"]);
  render(<OrderView number={12} returned="succeeded" />, { wrapper: Providers });
  expect(await screen.findByText(/Waiting for the confirmation/)).toBeInTheDocument();
  expect(await screen.findByText("Confirmed", {}, { timeout: 5000 })).toBeInTheDocument();
}, 10_000);
