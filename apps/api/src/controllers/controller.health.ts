import type { Request, Response } from "express";
import type { HealthResponse } from "../dtos/dto.common.js";

// GET /v1/health: is the process up? (Phase 1 adds a readiness check that also asks the database.)
export function health(_req: Request, res: Response<HealthResponse>): void {
  res.setHeader("cache-control", "no-store");
  res.json({ status: "ok", service: "cityhome-api", time: new Date().toISOString() });
}
