"use client";

import { errorMessage, useMeQuery } from "@/store/api";

export const button = "rounded border border-gray-300 px-3 py-1 text-sm disabled:text-gray-400";

// Hiding is only convenience: the API refuses anybody without the permission.
export function StaffOnly({ children }: Readonly<{ children: React.ReactNode }>) {
  const { data, isLoading } = useMeQuery();
  if (isLoading) return <p>Loading…</p>;
  if (!data?.user || data.user.role === "CUSTOMER") return <p role="alert">This part is for staff.</p>;
  return children;
}

export function Problem({ error }: Readonly<{ error: unknown }>) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-red-700">
      {errorMessage(error)}
    </p>
  );
}
