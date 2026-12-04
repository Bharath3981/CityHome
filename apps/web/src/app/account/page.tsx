import type { Metadata } from "next";
import { AccountView } from "@/components/account-view";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <>
      <h1 className="mb-4 text-2xl font-semibold">Your account</h1>
      <AccountView />
    </>
  );
}
