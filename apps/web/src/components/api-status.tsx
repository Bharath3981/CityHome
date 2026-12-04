export function ApiStatus({ online }: Readonly<{ online: boolean }>) {
  return (
    <p role="status" className={`inline-block rounded-full px-3 py-1 text-sm ${online ? "bg-green-100 text-green-900" : "bg-amber-100 text-amber-900"}`}>
      {online ? "API connected" : "API is not reachable"}
    </p>
  );
}
