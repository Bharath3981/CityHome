// Run after the catalog was changed outside the API (seed, SQL): yarn cache:clear
import { closeRedis } from "../src/repos/repo.redis.js";
import { invalidateCatalog } from "../src/services/service.cache.js";

console.log((await invalidateCatalog()) ? "Catalog cache cleared." : "Redis is not available: nothing to clear.");
await closeRedis();
