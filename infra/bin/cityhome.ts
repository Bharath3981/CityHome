// cdk deploy -c webOrigin=https://shop.example -c alarmEmail=you@example.com -c mailFrom=shop@example.com
import { App } from "aws-cdk-lib";
import { CityHomeStack } from "../lib/cityhome-stack.js";

const app = new App();
const text = (name: string) => app.node.tryGetContext(name) as string | undefined;

new CityHomeStack(app, "CityHome", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION ?? "us-east-1" },
  webOrigin: text("webOrigin") ?? "https://shop.example.invalid",
  alarmEmail: text("alarmEmail"),
  mailFrom: text("mailFrom"),
  redis: String(app.node.tryGetContext("redis") ?? "true") !== "false",
});
