// The only file that knows carts live in DynamoDB.
//   pk       CART#u:<userId>  or  CART#g:<guestId>
//   items    [{ sku, quantity }]   never a price
//   version  for "only write if nobody else wrote meanwhile"
//   ttl      seconds since 1970; DynamoDB deletes old carts by itself (not at once, so we check it too)
import { ConditionalCheckFailedException, CreateTableCommand, DescribeTableCommand, DynamoDBClient, ResourceNotFoundException, UpdateTimeToLiveCommand, waitUntilTableExists } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { env } from "../config/env.js";

export interface CartItem {
  sku: string;
  quantity: number;
}
export interface StoredCart {
  items: CartItem[];
  version: number; // 0: there is no cart yet
}

const TTL_SECONDS = 30 * 24 * 60 * 60;
const local = env.DYNAMODB_ENDPOINT && /\/\/(localhost|127\.0\.0\.1)/.test(env.DYNAMODB_ENDPOINT);

const client = new DynamoDBClient({
  region: env.AWS_REGION,
  endpoint: env.DYNAMODB_ENDPOINT,
  // DynamoDB Local accepts any value. On AWS the SDK takes the role of the machine: no keys in settings.
  ...(local ? { credentials: { accessKeyId: "local", secretAccessKey: "local" } } : {}),
});
const doc = DynamoDBDocumentClient.from(client);
const TableName = env.CART_TABLE;

const nowSeconds = () => Math.floor(Date.now() / 1000);
const alive = (item: Record<string, unknown> | undefined): StoredCart =>
  item && (item.ttl as number) > nowSeconds() ? { items: item.items as CartItem[], version: item.version as number } : { items: [], version: (item?.version as number) ?? 0 };

export async function get(pk: string): Promise<StoredCart> {
  const result = await doc.send(new GetCommand({ TableName, Key: { pk }, ConsistentRead: true }));
  return alive(result.Item);
}

// Writes only if the cart still has the version we read. false: somebody else wrote first.
export async function put(pk: string, items: CartItem[], readVersion: number): Promise<boolean> {
  try {
    await doc.send(
      new PutCommand({
        TableName,
        Item: { pk, items, version: readVersion + 1, ttl: nowSeconds() + TTL_SECONDS },
        ...(readVersion === 0
          ? { ConditionExpression: "attribute_not_exists(pk)" }
          : { ConditionExpression: "version = :v", ExpressionAttributeValues: { ":v": readVersion } }),
      }),
    );
    return true;
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException) return false;
    throw error;
  }
}

// Removes the cart and returns what it held. Of two callers at the same moment, only one gets the items.
export async function take(pk: string): Promise<CartItem[]> {
  const result = await doc.send(new DeleteCommand({ TableName, Key: { pk }, ReturnValues: "ALL_OLD" }));
  return alive(result.Attributes).items;
}

// For a laptop and the tests. On AWS the table is created by CDK (Phase 10).
export async function ensureTable(): Promise<void> {
  try {
    await client.send(new DescribeTableCommand({ TableName }));
    return;
  } catch (error) {
    if (!(error instanceof ResourceNotFoundException)) throw error;
  }
  await client.send(
    new CreateTableCommand({
      TableName,
      BillingMode: "PAY_PER_REQUEST",
      AttributeDefinitions: [{ AttributeName: "pk", AttributeType: "S" }],
      KeySchema: [{ AttributeName: "pk", KeyType: "HASH" }],
    }),
  );
  await waitUntilTableExists({ client, maxWaitTime: 30 }, { TableName });
  await client.send(new UpdateTimeToLiveCommand({ TableName, TimeToLiveSpecification: { Enabled: true, AttributeName: "ttl" } }));
}

export const close = () => client.destroy();
