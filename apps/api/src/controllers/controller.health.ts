import type { Request, Response } from "express";
import type { HealthResponse } from "../dtos/dto.common.js";
import { AppError } from "../errors/error.app.js";
import * as healthRepo from "../repos/repo.health.js";

// GET /v1/health: is the process up?
export function health(_req: Request, res: Response<HealthResponse>): void {
  res.setHeader("cache-control", "no-store");
  res.json({ status: "ok", service: "cityhome-api", time: new Date().toISOString() });
}

// GET /v1/health/ready: can it do its work? A load balancer sends no traffic until this says yes.
export async function ready(_req: Request, res: Response): Promise<void> {
  res.setHeader("cache-control", "no-store");
  try {
    await healthRepo.ping();
  } catch {
    throw new AppError(503, "NOT_READY", "The database is not reachable.");
  }
  res.json({ status: "ready" });
}
