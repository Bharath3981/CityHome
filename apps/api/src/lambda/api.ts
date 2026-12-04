// The whole Express app behind API Gateway.
import serverless from "serverless-http";
import { loadSecrets, once } from "./secrets.js";

const ready = once(async () => {
  await loadSecrets();
  const { app } = await import("../app.js");
  return serverless(app);
});

export const handler = async (event: object, context: object) => (await ready())(event, context);
