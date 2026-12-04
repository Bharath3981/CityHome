// RTK Query: the server's data (who is logged in, the cart) lives in its cache. No hand-written reducers or loading flags.
import { createApi } from "@reduxjs/toolkit/query/react";
import type { Cart, CheckoutRequest, Destination, Estimate, Order, Quote, Reviews, Store, StoreStock, User, Wish } from "@/lib/types";
import { baseQuery } from "./base-query";

export const api = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: ["Me", "Cart", "Order", "Wishlist", "Reviews", "Admin"], // a mutation "invalidates" a tag; queries that "provide" it are fetched again
  endpoints: (build) => ({
    me: build.query<{ user: User | null }, void>({
      async queryFn(_arg, api, extra) {
        const result = await baseQuery("/auth/me", api, extra);
        if (result.error?.status === 401) return { data: { user: null } }; // "nobody" is an answer, not a failure
        return result.error ? { error: result.error } : { data: result.data as { user: User } };
      },
      providesTags: ["Me"],
    }),
    login: build.mutation<{ user: User }, { email: string; password: string }>({
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
      invalidatesTags: (_r, error) => (error ? [] : ["Me", "Cart", "Order", "Wishlist", "Admin"]),
    }),
    register: build.mutation<{ user: User }, { name: string; email: string; password: string }>({
      query: (body) => ({ url: "/auth/register", method: "POST", body }),
      invalidatesTags: (_r, error) => (error ? [] : ["Me", "Cart", "Order", "Wishlist", "Admin"]),
    }),
    logout: build.mutation<null, void>({
      query: () => ({ url: "/auth/logout", method: "POST" }),
      invalidatesTags: ["Me", "Cart", "Order", "Wishlist", "Admin"],
    }),
    cart: build.query<Cart, void>({ query: () => "/cart", providesTags: ["Cart"] }),
    // Each change answers with the whole new cart, so we put it in the cache instead of asking again.
    addItem: build.mutation<Cart, { sku: string; quantity?: number }>({
      query: (body) => ({ url: "/cart/items", method: "POST", body }),
      onQueryStarted: (_arg, lifecycle) => keep(lifecycle),
    }),
    setQuantity: build.mutation<Cart, { sku: string; quantity: number }>({
      query: ({ sku, quantity }) => ({ url: `/cart/items/${sku}`, method: "PATCH", body: { quantity } }),
      onQueryStarted: (_arg, lifecycle) => keep(lifecycle),
    }),
    removeItem: build.mutation<Cart, { sku: string }>({
      query: ({ sku }) => ({ url: `/cart/items/${sku}`, method: "DELETE" }),
      onQueryStarted: (_arg, lifecycle) => keep(lifecycle),
    }),
    estimate: build.query<Estimate, { postalCode: string; sku: string }>({ query: (params) => ({ url: "/delivery/estimate", params }) }),
    stores: build.query<{ stores: StoreStock[] }, { sku: string }>({ query: (params) => ({ url: "/stores", params }) }),
    showrooms: build.query<{ stores: Store[] }, void>({ query: () => "/showrooms" }),
    // a POST that only reads, so it is a query
    quote: build.query<Quote, Destination>({ query: (body) => ({ url: "/checkout/quote", method: "POST", body }), providesTags: ["Cart"] }),
    checkout: build.mutation<{ number: number }, { key: string; body: CheckoutRequest }>({
      query: ({ key, body }) => ({ url: "/checkout", method: "POST", body, headers: { "Idempotency-Key": key } }),
      invalidatesTags: (_r, error) => (error ? [] : ["Order"]),
    }),
    orders: build.query<{ orders: Order[] }, void>({ query: () => "/orders", providesTags: ["Order"] }),
    order: build.query<Order, number>({ query: (number) => `/orders/${number}`, providesTags: ["Order"] }),
    pay: build.mutation<{ clientSecret: string; publishableKey: string }, number>({ query: (number) => ({ url: `/orders/${number}/pay`, method: "POST" }) }),
    wishlist: build.query<{ items: Wish[] }, void>({ query: () => "/wishlist", providesTags: ["Wishlist"] }),
    setWish: build.mutation<{ items: Wish[] }, { sku: string; wanted: boolean }>({
      query: ({ sku, wanted }) => ({ url: `/wishlist/${sku}`, method: wanted ? "PUT" : "DELETE" }),
      invalidatesTags: ["Wishlist"],
    }),
    reviews: build.query<Reviews, number>({ query: (number) => `/products/${number}/reviews`, providesTags: ["Reviews"] }),
    addReview: build.mutation<{ message: string }, { number: number; rating: number; body: string }>({
      query: ({ number, ...body }) => ({ url: `/products/${number}/reviews`, method: "POST", body }),
    }),
    requestReturn: build.mutation<Order, { number: number; sku: string; quantity: number; reason: string }>({
      query: ({ number, ...body }) => ({ url: `/orders/${number}/returns`, method: "POST", body }),
      invalidatesTags: ["Order"],
    }),
    cancelOrder: build.mutation<Order, number>({ query: (number) => ({ url: `/orders/${number}/cancel`, method: "POST" }), invalidatesTags: ["Order"] }),
  }),
});

async function keep({ dispatch, queryFulfilled }: { dispatch: (action: never) => unknown; queryFulfilled: PromiseLike<{ data: Cart }> }) {
  try {
    const { data } = await queryFulfilled;
    dispatch(api.util.upsertQueryData("cart", undefined, data) as never);
  } catch {
    // the component that asked shows the error
  }
}

export const errorMessage = (error: unknown): string =>
  (error as { data?: { message?: string } } | undefined)?.data?.message ?? "Something went wrong. Please try again.";

export const { useMeQuery, useLoginMutation, useRegisterMutation, useLogoutMutation, useCartQuery, useAddItemMutation, useSetQuantityMutation, useRemoveItemMutation } = api;
export const { useEstimateQuery, useStoresQuery, useShowroomsQuery, useQuoteQuery, useCheckoutMutation, useOrdersQuery, useOrderQuery, useCancelOrderMutation, usePayMutation } = api;
export const { useWishlistQuery, useSetWishMutation, useReviewsQuery, useAddReviewMutation, useRequestReturnMutation } = api;
