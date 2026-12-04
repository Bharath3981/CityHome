import { notFound } from "next/navigation";
import { AdminOrderDetail } from "@/components/admin/order";

export default async function Page({ params }: Readonly<{ params: Promise<{ number: string }> }>) {
  const { number } = await params;
  if (!/^\d{1,9}$/.test(number)) notFound();
  return <AdminOrderDetail number={Number(number)} />;
}
