// Staff endpoints, added to the same API slice. One tag, "Admin": after any change the open lists are fetched again.
import { api } from "./api";

export interface AdminOrderRow {
  number: number;
  status: string;
  fulfilment: string;
  email: string;
  totalMinor: number;
  currency: string;
  date: string;
}
export interface AdminOrder extends AdminOrderRow {
  refundedMinor: number;
  lines: { sku: string; name: string; quantity: number; shipped: number }[];
  shipments: { id: string; deliveredAt: string | null; lines: { sku: string; quantity: number }[] }[];
  history: { status: string; note: string | null; at: string }[];
}
export interface AdminReturn {
  id: string;
  orderNumber: number;
  name: string;
  quantity: number;
  reason: string;
  status: string;
}
export interface PendingReview {
  id: string;
  rating: number;
  body: string;
  author: string;
  product: string;
}
export interface AdminProduct {
  number: number;
  name: string;
  status: string;
  variants: { sku: string; color: string; priceMinor: number; stock: { locationId: string; location: string; onHand: number; reserved: number }[] }[];
}
export interface ImportResult {
  rows: number;
  applied: boolean;
  errors: { line: number; message: string }[];
}

export const adminApi = api.injectEndpoints({
  endpoints: (build) => ({
    adminOrders: build.query<{ orders: AdminOrderRow[]; nextBefore: number | null }, { status?: string; before?: number }>({
      query: (params) => ({ url: "/admin/orders", params: JSON.parse(JSON.stringify(params)) as Record<string, string> }),
      providesTags: ["Admin"],
    }),
    adminOrder: build.query<AdminOrder, number>({ query: (number) => `/admin/orders/${number}`, providesTags: ["Admin"] }),
    // one mutation for the simple staff actions: the address says what happens
    adminAction: build.mutation<unknown, { url: string; method?: "POST" | "PATCH" | "PUT" | "DELETE"; body?: object }>({
      query: ({ url, method = "POST", body }) => ({ url: `/admin${url}`, method, body }),
      // also after a refusal: somebody else may have changed it, so show the truth
      invalidatesTags: ["Admin", "Order", "Reviews"],
    }),
    adminReturns: build.query<{ returns: AdminReturn[] }, void>({ query: () => "/admin/returns", providesTags: ["Admin"] }),
    adminReviews: build.query<{ reviews: PendingReview[] }, void>({ query: () => "/admin/reviews", providesTags: ["Admin"] }),
    adminProducts: build.query<{ products: AdminProduct[] }, { q: string; page: number }>({
      query: ({ q, page }) => ({ url: "/admin/products", params: q ? { q, page } : { page } }),
      providesTags: ["Admin"],
    }),
    importCsv: build.mutation<ImportResult, { csv: string; dryRun: boolean }>({
      query: ({ csv, dryRun }) => ({ url: `/admin/imports?dryRun=${dryRun}`, method: "POST", body: csv, headers: { "content-type": "text/csv" } }),
      invalidatesTags: (r) => (r?.applied ? ["Admin"] : []),
    }),
  }),
});

export const { useAdminOrdersQuery, useAdminOrderQuery, useAdminActionMutation, useAdminReturnsQuery, useAdminReviewsQuery, useAdminProductsQuery, useImportCsvMutation } = adminApi;
