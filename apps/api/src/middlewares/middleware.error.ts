import type { ErrorRequestHandler, RequestHandler } from "express";
import type { ErrorResponse } from "../dtos/dto.common.js";
import { AppError, NotFoundError } from "../errors/error.app.js";

export const notFound: RequestHandler = () => {
  throw new NotFoundError("No such endpoint.");
};

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const requestId = String(res.locals.requestId ?? "");
  // Errors from Express itself (a malformed or too large body) carry their own 4xx status.
  const status = error instanceof AppError ? error.status : typeof error?.status === "number" && error.status < 500 ? error.status : 500;

  const body: ErrorResponse =
    error instanceof AppError
      ? { code: error.code, message: error.message, details: error.details, requestId }
      : status < 500
        ? { code: "BAD_REQUEST", message: "The request could not be read.", requestId }
        : { code: "INTERNAL_ERROR", message: "Something went wrong.", requestId }; // never leak the cause

  if (status >= 500) req.log?.error({ err: error }, "unhandled error");
  res.status(status).json(body);
};
