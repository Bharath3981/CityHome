import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderView } from "@/components/order-view";

export const metadata: Metadata = { title: "Your order" };

type Props = { params: Promise<{ number: string }>; searchParams: Promise<{ redirect_status?: string }> };

export default async function OrderPage({ params, searchParams }: Readonly<Props>) {
  const { number } = await params;
  if (!/^\d{1,9}$/.test(number)) notFound();
  return <OrderView number={Number(number)} returned={(await searchParams).redirect_status} />;
}
