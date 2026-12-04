// Shapes every endpoint shares.
export interface ErrorResponse {
  code: string; // a fixed word the client can switch on
  message: string; // for a person
  details?: unknown;
  requestId: string; // quote it when reporting a problem: it is in the server log too
}

export interface HealthResponse {
  status: "ok";
  service: "cityhome-api";
  time: string; // ISO date
}
