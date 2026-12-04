import { formatMoney, percentOff } from "@/lib/money";
import type { Money } from "@/lib/types";

export function Price({ priceMinor, compareAtMinor, currency, large = false }: Readonly<Money & { large?: boolean }>) {
  const off = percentOff(priceMinor, compareAtMinor);
  return (
    <p className={`flex flex-wrap items-baseline gap-2 ${large ? "text-2xl" : "text-base"}`}>
      <span className={`font-semibold ${off ? "text-red-700" : ""}`}>{formatMoney(priceMinor, currency)}</span>
      {off !== null && (
        <>
          {/* the words are for screen readers: a line through a number says nothing to them */}
          <s className="text-sm text-gray-600">
            <span className="sr-only">Was </span>
            {formatMoney(compareAtMinor!, currency)}
          </s>
          <span className="text-sm text-red-700">{off}% off</span>
        </>
      )}
    </p>
  );
}
