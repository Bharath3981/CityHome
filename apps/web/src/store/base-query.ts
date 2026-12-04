// Every request of the browser goes through here. When the short-lived access token has expired, the API answers
// 401 TOKEN_EXPIRED: we get a new one with the refresh token and send the request again, and the caller never notices.
import { fetchBaseQuery, type BaseQueryFn, type FetchArgs, type FetchBaseQueryError } from "@reduxjs/toolkit/query/react";

const raw = fetchBaseQuery({
  // absolute, because the test environment cannot request a relative address
  baseUrl: `${typeof window === "undefined" ? "" : window.location.origin}/api/v1`,
  fetchFn: (...args) => fetch(...args),
});

// One refresh at a time. A refresh token works once: two refreshes with the same one look like theft to the API.
let refreshing: Promise<void> | null = null;

export const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (args, api, extra) => {
  if (refreshing) await refreshing;
  let result = await raw(args, api, extra);
  if (result.error?.status === 401 && (result.error.data as { code?: string } | undefined)?.code === "TOKEN_EXPIRED") {
    refreshing ??= (async () => {
      const refresh = async () => void (await raw({ url: "/auth/refresh", method: "POST" }, api, extra));
      // across tabs of the same browser too, where the browser can
      await (navigator.locks ? navigator.locks.request("cityhome-refresh", refresh) : refresh());
    })().finally(() => {
      refreshing = null;
    });
    await refreshing;
    result = await raw(args, api, extra); // if the refresh failed, the API has removed the cookies: we are a guest now
  }
  return result;
};
