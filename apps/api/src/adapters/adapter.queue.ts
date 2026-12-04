// A queue, as the rest of the code sees it. Behind it is Amazon SQS, or ElasticMQ on a laptop: the same API.
import { ChangeMessageVisibilityCommand, CreateQueueCommand, DeleteMessageCommand, GetQueueAttributesCommand, ReceiveMessageCommand, SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs";
import { env } from "../config/env.js";

export const MAX_RECEIVES = 5; // after this many failed tries a message is moved to the dead-letter queue

export interface Message {
  body: string;
  receipt: string;
  receives: number; // how many times it has been handed out, this time included
}

const local = env.SQS_ENDPOINT && /\/\/(localhost|127\.0\.0\.1)/.test(env.SQS_ENDPOINT);
const client = new SQSClient({
  region: env.AWS_REGION,
  endpoint: env.SQS_ENDPOINT,
  ...(local ? { credentials: { accessKeyId: "local", secretAccessKey: "local" } } : {}),
});

const urlOf = async (name: string, attributes: Record<string, string> = {}) =>
  (await client.send(new CreateQueueCommand({ QueueName: name, Attributes: attributes }))).QueueUrl!; // creating an existing queue returns it

export async function openQueue(name: string) {
  const deadLetterUrl = await urlOf(`${name}-dlq`);
  const arn = (await client.send(new GetQueueAttributesCommand({ QueueUrl: deadLetterUrl, AttributeNames: ["QueueArn"] }))).Attributes!.QueueArn!;
  const url = await urlOf(name, { VisibilityTimeout: "30", RedrivePolicy: JSON.stringify({ deadLetterTargetArn: arn, maxReceiveCount: MAX_RECEIVES }) });

  const receiveFrom = async (queueUrl: string, waitSeconds: number): Promise<Message[]> => {
    const out = await client.send(new ReceiveMessageCommand({ QueueUrl: queueUrl, MaxNumberOfMessages: 10, WaitTimeSeconds: waitSeconds, MessageSystemAttributeNames: ["ApproximateReceiveCount"] }));
    return (out.Messages ?? []).map((m) => ({ body: m.Body!, receipt: m.ReceiptHandle!, receives: Number(m.Attributes?.ApproximateReceiveCount ?? 1) }));
  };

  return {
    send: async (body: string) => void (await client.send(new SendMessageCommand({ QueueUrl: url, MessageBody: body }))),
    receive: (waitSeconds: number) => receiveFrom(url, waitSeconds),
    receiveDead: (waitSeconds: number) => receiveFrom(deadLetterUrl, waitSeconds),
    done: async (receipt: string) => void (await client.send(new DeleteMessageCommand({ QueueUrl: url, ReceiptHandle: receipt }))),
    retryIn: async (receipt: string, seconds: number) => void (await client.send(new ChangeMessageVisibilityCommand({ QueueUrl: url, ReceiptHandle: receipt, VisibilityTimeout: seconds }))),
  };
}

export type Queue = Awaited<ReturnType<typeof openQueue>>;
export const closeQueues = () => client.destroy();
