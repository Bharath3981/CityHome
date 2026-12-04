import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-3 py-10 text-center">
      <h1 className="text-2xl font-semibold">We took a wrong turn</h1>
      <p>That page does not exist.</p>
      <Link href="/" className="underline">
        Back to the home page
      </Link>
    </div>
  );
}
