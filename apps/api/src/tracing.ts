// OpenTelemetry traces: where did the time of a request go? Off unless OTEL_TRACES is "console" or "otlp".
// Loaded with --import, BEFORE the app, so that it can wrap the libraries as they are imported.
import { register } from "node:module";
import { ExpressInstrumentation } from "@opentelemetry/instrumentation-express";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { IORedisInstrumentation } from "@opentelemetry/instrumentation-ioredis";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { ConsoleSpanExporter } from "@opentelemetry/sdk-trace";
import { PrismaInstrumentation } from "@prisma/instrumentation";

const target = process.env.OTEL_TRACES;
if (target === "console" || target === "otlp") {
  register("@opentelemetry/instrumentation/hook.mjs", import.meta.url);
  const sdk = new NodeSDK({
    serviceName: "cityhome-api",
    // otlp: sent to OTEL_EXPORTER_OTLP_ENDPOINT (a collector, Jaeger, ...); console: printed, for a first look
    traceExporter: target === "otlp" ? new OTLPTraceExporter() : new ConsoleSpanExporter(),
    instrumentations: [new HttpInstrumentation(), new ExpressInstrumentation(), new IORedisInstrumentation(), new PrismaInstrumentation()],
  });
  sdk.start();
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => void sdk.shutdown().catch(() => {}));
}
