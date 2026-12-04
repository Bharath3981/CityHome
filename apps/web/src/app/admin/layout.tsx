import type { Metadata } from "next";
import Link from "next/link";
import { StaffOnly } from "@/components/admin/shared";

export const metadata: Metadata = { title: "Admin" };

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <h1 className="mb-2 text-2xl font-semibold">Admin</h1>
      <nav aria-label="Admin" className="mb-4 flex gap-4 text-sm underline">
        <Link href="/admin">Orders</Link>
        <Link href="/admin/returns">Returns</Link>
        <Link href="/admin/reviews">Reviews</Link>
        <Link href="/admin/catalog">Catalog</Link>
      </nav>
      <StaffOnly>{children}</StaffOnly>
    </>
  );
}
