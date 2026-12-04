# Phase 10: AWS with CDK, alarms, runbook, Builder.io

**Status:** code written and checked locally, 2026-12-04. **Nothing is deployed to AWS**, and no Builder.io account
is connected.

## What was built

| Part | Files |
|---|---|
| Stack | `infra/lib/cityhome-stack.ts`, tests in `infra/test` |
| Functions | `apps/api/src/lambda/` (api, publish, email, sweep, secrets) |
| AWS adapters | `adapter.events` (EventBridge), `adapter.ses` (email) |
| Alarms and runbook | in the stack, [RUNBOOK](../RUNBOOK.md) |
| CMS banner | `apps/web/src/lib/cms.ts` |

```mermaid
flowchart LR
  W[Web app, hosted separately] --> G[API Gateway] --> A[Lambda: Express]
  A --> PG[(RDS PostgreSQL)] & D[(DynamoDB)] & R[(ElastiCache)]
  T[every minute] --> P[Lambda: publisher] --> E[EventBridge] --> Q[SQS + DLQ] --> M[Lambda: mailer] --> S[SES]
  T --> SW[Lambda: sweeper]
```

## Checked
- `yarn test` in `infra`: private encrypted database, no open security groups, dead-letter queue and alarm, no secrets
  in function settings, throttled API.
- `yarn synth` builds the template and the function bundles.
- The bundled API and sweeper ran on this laptop against the local services: health, products, cart, register
  cookies, a signed webhook. The publisher and mailer need real AWS and have not run.

## Builder.io banner
Create a **data model** named `home-banner` with text fields `eyebrow`, `headline`, `linkUrl`, `linkLabel`, publish
one entry, and give the web app `BUILDER_PUBLIC_KEY` (the public key). Not tried against a real account.

## Ideas to explain
- **Infrastructure as code:** reviewed, repeatable, and `diff` shows what a change will replace.
- **Lambda and connections:** each copy has its own pool; keep it small, use RDS Proxy under load.
- **Cold starts:** the app and secrets load once per copy.
- **Least privilege** with `grant…` methods; secrets read at start, not written into settings.
- **Migrations inside the network** (CodeBuild), because the database has no public address.
- **EventBridge in front of SQS:** more consumers can subscribe without changing the publisher.

## What is not done
- Deployment itself, and with it: whether IAM permissions, Prisma on Lambda and migrations work on AWS.
- Hosting of the web app, CloudFront, WAF, a custom domain, RDS Proxy, Multi-AZ.
- Step Functions: fulfilment here is staff clicking steps, so a state machine would add nothing yet.
- No pipeline that deploys; no Builder.io visual page builder (only structured content).
- Tracing on AWS is X-Ray's own; the OpenTelemetry setup of Phase 9 is not loaded in Lambda.

## Interview questions
1. Why is the database in a private subnet, and how do migrations reach it?
2. What goes wrong when many Lambdas connect to PostgreSQL?
3. What is a cold start, and what makes it worse here?
4. SQS or EventBridge: when do you use which?
5. How would you deploy a database change without downtime?
6. Which parts of this stack cost money when nobody visits?
