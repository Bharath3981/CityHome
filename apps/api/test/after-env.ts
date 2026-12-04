// After each test file: close the Redis connection, or Jest waits for it.
import { closeRedis } from "../src/repos/repo.redis.js";

afterAll(() => closeRedis());
