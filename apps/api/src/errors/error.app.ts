// Errors the services throw. middleware.error turns them into the one error shape of the API.
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Not found.") {
    super(404, "NOT_FOUND", message);
  }
}

// 401. The code tells the web app whether a refresh may help (TOKEN_EXPIRED) or the person must log in.
export class UnauthorizedError extends AppError {
  constructor(code: "NOT_LOGGED_IN" | "TOKEN_EXPIRED" | "BAD_CREDENTIALS", message: string) {
    super(401, code, message);
  }
}
