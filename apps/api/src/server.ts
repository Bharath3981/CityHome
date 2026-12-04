import { app, logger } from "./app.js";
import { env } from "./config/env.js";

const server = app.listen(env.PORT, () => logger.info(`CityHome API on http://localhost:${env.PORT}`));

// Finish the requests in flight before stopping: what a container does on every deployment.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    logger.info(`${signal}: closing`);
    server.close(() => process.exit(0));
  });
}
