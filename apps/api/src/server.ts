import { app, logger } from "./app.js";
import { env } from "./config/env.js";
import { db } from "./repos/repo.client.js";
import { closeRedis } from "./repos/repo.redis.js";
import { releaseExpired } from "./services/service.order.js";

const server = app.listen(env.PORT, () => logger.info(`CityHome API on http://localhost:${env.PORT}`));

// Unpaid orders give their stock back. Safe with several servers: each order is released only once.
// On AWS this becomes a scheduled function (Phase 10).
const sweeper = setInterval(() => {
  releaseExpired()
    .then((n) => n && logger.info(`released ${n} unpaid order(s)`))
    .catch((err: unknown) => logger.error({ err }, "release of unpaid orders failed"));
}, 60_000);

// Finish the requests in flight before stopping: what a container does on every deployment.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    logger.info(`${signal}: closing`);
    clearInterval(sweeper);
    server.close(() => void Promise.all([db.$disconnect(), closeRedis()]).then(() => process.exit(0)));
  });
}
