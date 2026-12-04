import { formatMoney } from "@/lib/money";
import type { Quote } from "@/lib/types";

export function Totals({ amounts }: Readonly<{ amounts: Quote }>) {
  const rows: [string, number][] = [
    ["Subtotal", amounts.subtotalMinor],
    ["Delivery", amounts.deliveryMinor],
    ["Tax", amounts.taxMinor],
    ["Total", amounts.totalMinor],
  ];
  return (
    <dl className="space-y-1">
      {rows.map(([name, value]) => (
        <div key={name} className={`flex justify-between ${name === "Total" ? "border-t border-gray-200 pt-1 font-semibold" : ""}`}>
          <dt>{name}</dt>
          <dd>{formatMoney(value, amounts.currency)}</dd>
        </div>
      ))}
    </dl>
  );
}
