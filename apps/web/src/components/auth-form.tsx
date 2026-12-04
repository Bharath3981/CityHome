"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { errorMessage, useLoginMutation, useRegisterMutation } from "@/store/api";

export function AuthForm({ mode, returnTo }: Readonly<{ mode: "login" | "register"; returnTo: string }>) {
  const router = useRouter();
  const [login, loginState] = useLoginMutation();
  const [register, registerState] = useRegisterMutation();
  const isRegister = mode === "register";
  const { isLoading, error } = isRegister ? registerState : loginState;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email"));
    const password = String(data.get("password"));
    const result = await (isRegister ? register({ name: String(data.get("name")), email, password }) : login({ email, password }));
    if (!("error" in result)) router.push(returnTo);
  }

  const input = "mt-1 w-full rounded border border-gray-300 px-3 py-2";
  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-semibold">{isRegister ? "Create an account" : "Log in"}</h1>
      {isRegister && (
        <label className="block">
          Name
          <input name="name" required maxLength={100} autoComplete="name" className={input} />
        </label>
      )}
      <label className="block">
        Email
        <input name="email" type="email" required autoComplete="email" className={input} />
      </label>
      <label className="block">
        Password
        <input name="password" type="password" required minLength={isRegister ? 8 : 1} autoComplete={isRegister ? "new-password" : "current-password"} className={input} />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {errorMessage(error)}
        </p>
      )}
      <button type="submit" disabled={isLoading} className="w-full rounded bg-gray-900 px-4 py-3 text-white disabled:bg-gray-400">
        {isRegister ? "Create account" : "Log in"}
      </button>
      <p className="text-sm">
        <Link href={`${isRegister ? "/login" : "/register"}?returnTo=${encodeURIComponent(returnTo)}`} className="underline">
          {isRegister ? "I already have an account" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}
