// Every minute: moves new outbox rows to EventBridge.
import { loadSecrets, once } from "./secrets.js";

const ready = once(async () => {
  await loadSecrets();
  const { publishEvent } = await import("../adapters/adapter.events.js");
  const outbox = await import("../repos/repo.outbox.js");
  const busName = process.env.EVENT_BUS!;
  return async () => {
    let total = 0;
    for (let batch = 0; batch < 20; batch++) {
      const done = await outbox.publishBatch((row) => publishEvent(busName, { id: String(row.id), type: row.event_type, orderId: row.aggregate_id }));
      total += done;
      if (!done) break;
    }
    return { published: total };
  };
});

export const handler = async () => (await ready())();
