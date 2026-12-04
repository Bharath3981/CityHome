"use client";

import { useReportWebVitals } from "next/web-vitals";

const WANTED = new Set(["LCP", "CLS", "INP", "FCP", "TTFB"]);

// Sends what real visitors experience. sendBeacon still delivers while the page is being closed, when LCP and CLS
// are final.
function report(metric: { name: string; value: number; rating?: string }) {
  if (!WANTED.has(metric.name) || !navigator.sendBeacon) return;
  const body = JSON.stringify({ name: metric.name, value: metric.value, rating: metric.rating, path: window.location.pathname });
  navigator.sendBeacon("/api/v1/vitals", new Blob([body], { type: "application/json" }));
}

export function WebVitals() {
  useReportWebVitals(report);
  return null;
}
