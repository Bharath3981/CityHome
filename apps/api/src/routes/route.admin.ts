// Staff only. Every route names the permission it needs; the test test/admin.test.ts walks this list.
import express, { Router, type RequestHandler } from "express";
import type { Permission } from "../config/permissions.js";
import * as admin from "../controllers/controller.admin.js";
import { requireAuth } from "../middlewares/middleware.auth.js";
import { requirePermission } from "../middlewares/middleware.permission.js";

type Method = "get" | "post" | "patch" | "put" | "delete";
export const adminRoutes: [Method, string, Permission, ...RequestHandler[]][] = [
  ["get", "/orders", "orders:read", admin.orders],
  ["get", "/orders/:number", "orders:read", admin.order],
  ["post", "/orders/:number/prepare", "orders:fulfil", admin.prepare],
  ["post", "/orders/:number/shipments", "orders:fulfil", admin.ship],
  ["post", "/shipments/:id/delivered", "orders:fulfil", admin.deliver],
  ["post", "/orders/:number/cancel", "orders:cancel", admin.cancel],
  ["get", "/returns", "orders:read", admin.returnList],
  ["post", "/returns/:id/approve", "returns:decide", admin.approveReturn],
  ["post", "/returns/:id/reject", "returns:decide", admin.rejectReturn],
  ["post", "/returns/:id/receive", "orders:fulfil", admin.receiveReturn],
  ["post", "/returns/:id/refund", "returns:decide", admin.refundReturn],
  ["get", "/reviews", "reviews:moderate", admin.reviews],
  ["post", "/reviews/:id/approve", "reviews:moderate", admin.approveReview],
  ["delete", "/reviews/:id", "reviews:moderate", admin.rejectReview],
  ["get", "/products", "catalog:write", admin.products],
  ["patch", "/products/:number", "catalog:write", admin.updateProduct],
  ["patch", "/variants/:sku", "catalog:write", admin.updateVariant],
  ["put", "/variants/:sku/stock", "catalog:write", admin.setStock],
  ["post", "/imports", "catalog:write", express.text({ type: "text/csv", limit: "100kb" }), admin.importCatalog],
  ["get", "/audit", "audit:read", admin.audit],
];

export const adminRouter = Router();
adminRouter.use(requireAuth, (_req, res, next) => {
  res.setHeader("cache-control", "no-store");
  next();
});
for (const [method, path, permission, ...handlers] of adminRoutes) adminRouter[method](path, requirePermission(permission), ...handlers);
