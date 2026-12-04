import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { safeReturnTo } from "@/lib/return-to";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: Readonly<{ searchParams: Promise<{ returnTo?: string | string[] }> }>) {
  return <AuthForm mode="login" returnTo={safeReturnTo((await searchParams).returnTo)} />;
}
