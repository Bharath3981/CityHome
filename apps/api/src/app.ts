// The Express app, without listening: tests use it directly, and server.ts (later a Lambda handler) starts it.
import { trace } from "@opentelemetry/api";
import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { pino } from "pino";
import { pinoHttp } from "pino-http";
import { env } from "./config/env.js";
import * as paymentController from "./controllers/controller.payment.js";
import { errorHandler, notFound } from "./middlewares/middleware.error.js";
import { checkOrigin } from "./middlewares/middleware.origin.js";
import { requestId } from "./middlewares/middleware.request-id.js";
import { v1Router } from "./routes/route.index.js";

// Structured (JSON) logs. Cookies and the Authorization header are never written.
export const logger = pino({
  level: env.NODE_ENV === "test" ? "silent" : env.LOG_LEVEL,
  // with tracing on, every log line says which trace it belongs to
  mixin: () => {
    const span = trace.getActiveSpan()?.spanContext();
    return span ? { trace_id: span.traceId, span_id: span.spanId } : {};
  },
  redact: ["req.headers.authorization", "req.headers.cookie", 'res.headers["set-cookie"]'],
});

export const app = express();

app.disable("x-powered-by");
app.set("trust proxy", env.TRUST_PROXY); // decides what req.ip is, so what the rate limits count
app.use(requestId);
app.use(pinoHttp({ logger, genReqId: (_req, res) => String((res as express.Response).locals.requestId) }));
app.use(helmet());
// Before the JSON parser: the signature is computed over the exact bytes Stripe sent.
app.post("/v1/webhooks/stripe", express.raw({ type: "application/json", limit: "1mb" }), paymentController.stripeWebhook);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use(checkOrigin);
app.use("/v1", v1Router);
app.use(notFound);
app.use(errorHandler); // must be last
