// On AWS the outbox is published to EventBridge; a rule forwards the order events to the email queue.
import { EventBridgeClient, PutEventsCommand } from "@aws-sdk/client-eventbridge";

export const EVENT_SOURCE = "cityhome.api";
const client = new EventBridgeClient({});

export async function publishEvent(busName: string, detail: { id: string; type: string; orderId: string }): Promise<void> {
  const out = await client.send(new PutEventsCommand({ Entries: [{ EventBusName: busName, Source: EVENT_SOURCE, DetailType: detail.type, Detail: JSON.stringify(detail) }] }));
  // PutEvents answers "success" even when an entry was refused
  if (out.FailedEntryCount) throw new Error(`EventBridge refused the event: ${out.Entries?.[0]?.ErrorCode}`);
}
