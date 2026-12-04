import { db } from "./repo.client.js";

export const ping = () => db.$queryRaw`SELECT 1`;
