// Every minute: unpaid orders give their stock back.
import { loadSecrets, once } from "./secrets.js";

const ready = once(async () => {
  await loadSecrets();
  return (await import("../services/service.order.js")).releaseExpired;
});

export const handler = async () => ({ released: await (await ready())() });
