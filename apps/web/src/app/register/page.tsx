import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { safeReturnTo } from "@/lib/return-to";

export const metadata: Metadata = { title: "Create an account" };

export default async function RegisterPage({ searchParams }: Readonly<{ searchParams: Promise<{ returnTo?: string | string[] }> }>) {
  return <AuthForm mode="register" returnTo={safeReturnTo((await searchParams).returnTo)} />;
}
