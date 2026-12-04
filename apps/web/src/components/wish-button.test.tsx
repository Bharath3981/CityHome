import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Providers } from "@/store/providers";
import { WishButton } from "./wish-button";

it("saves and removes, and can be pressed again after each", async () => {
  let items: { sku: string }[] = [];
  global.fetch = jest.fn(async (input: Request) => {
    const path = new URL(input.url).pathname;
    if (input.method === "PUT") items = [{ sku: "A-1" }];
    if (input.method === "DELETE") items = [];
    const body = path.endsWith("/auth/me") ? { user: { id: "u", name: "T", email: "t@example.test", role: "CUSTOMER" } } : { items };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;

  render(<WishButton sku="A-1" />, { wrapper: Providers });
  fireEvent.click(await screen.findByRole("button", { name: /Save to wishlist/ }));
  const saved = await screen.findByRole("button", { name: /Saved to wishlist/ });
  await waitFor(() => expect(saved).toBeEnabled());
  fireEvent.click(saved);
  await waitFor(() => expect(screen.getByRole("button", { name: /Save to wishlist/ })).toBeEnabled());
});
