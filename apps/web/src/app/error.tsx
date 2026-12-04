"use client";

export default function ErrorPage({ reset }: Readonly<{ error: Error; reset: () => void }>) {
  return (
    <div role="alert" className="space-y-3 py-10 text-center">
      <h1 className="text-2xl font-semibold">This page could not be loaded</h1>
      <p>Please try again in a moment.</p>
      <button type="button" onClick={reset} className="rounded bg-gray-900 px-4 py-2 text-white">
        Try again
      </button>
    </div>
  );
}
