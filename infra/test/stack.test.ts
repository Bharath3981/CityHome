// The promises the infrastructure makes, checked on the generated CloudFormation. Nothing is deployed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { CityHomeStack } from "../lib/cityhome-stack.js";

const synth = (extra: { mailFrom?: string; redis?: boolean } = {}) => {
  const app = new App({ context: { "aws:cdk:bundling-stacks": [] } }); // no bundling: only the template is checked
  return Template.fromStack(new CityHomeStack(app, "Test", { webOrigin: "https://shop.example.invalid", redis: true, ...extra }));
};
const template = synth({ mailFrom: "shop@example.invalid" });

test("the database is private, encrypted and hard to delete", () => {
  template.hasResourceProperties("AWS::RDS::DBInstance", { PubliclyAccessible: false, StorageEncrypted: true, DeletionProtection: true });
  template.hasResource("AWS::RDS::DBInstance", { DeletionPolicy: "Snapshot" });
  template.hasResource("AWS::DynamoDB::Table", { DeletionPolicy: "Retain" });
});

test("nothing accepts connections from the whole internet", () => {
  for (const [type, key] of [["AWS::EC2::SecurityGroup", "SecurityGroupIngress"], ["AWS::EC2::SecurityGroupIngress", null]] as const) {
    for (const resource of Object.values(template.findResources(type))) {
      const rules = key ? (resource.Properties[key] ?? []) : [resource.Properties];
      for (const rule of rules) assert.notEqual(rule.CidrIp, "0.0.0.0/0");
    }
  }
});

test("a message that keeps failing goes to the dead-letter queue, and that raises an alarm", () => {
  template.hasResourceProperties("AWS::SQS::Queue", { RedrivePolicy: { maxReceiveCount: 5 } });
  template.hasResourceProperties("AWS::Lambda::EventSourceMapping", { FunctionResponseTypes: ["ReportBatchItemFailures"] });
  template.hasResourceProperties("AWS::CloudWatch::Alarm", { MetricName: "ApproximateNumberOfMessagesVisible", AlarmActions: Match.anyValue() });
});

test("no secret value is written into a function's settings", () => {
  for (const fn of Object.values(template.findResources("AWS::Lambda::Function"))) {
    const names = Object.keys(fn.Properties.Environment?.Variables ?? {});
    for (const name of ["JWT_SECRET", "DATABASE_URL", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]) assert.ok(!names.includes(name), name);
  }
});

test("no policy allows every action", () => {
  for (const policy of Object.values(template.findResources("AWS::IAM::Policy"))) {
    for (const statement of policy.Properties.PolicyDocument.Statement) assert.ok(![statement.Action].flat().includes("*"));
  }
});

test("the public API is throttled", () => {
  template.hasResourceProperties("AWS::ApiGatewayV2::Stage", { DefaultRouteSettings: { ThrottlingRateLimit: 50, ThrottlingBurstLimit: 100 } });
});

test("email and Redis are optional", () => {
  const small = synth({ redis: false });
  small.resourceCountIs("AWS::ElastiCache::CacheCluster", 0);
  small.resourceCountIs("AWS::Lambda::EventSourceMapping", 0);
});
