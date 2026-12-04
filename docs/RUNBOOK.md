# Runbook

Written for the AWS setup in `infra/`. **Nothing has been deployed yet**, so treat these as untested instructions.

## Before the first deploy
- **It costs money while it exists** (NAT gateway, database, Redis are billed by the hour). Set an AWS budget alarm.
  `-c redis=false` saves the cache's cost but switches rate limiting off.
- Sign in to AWS, then bootstrap once, in `infra/`: `yarn cdk bootstrap`
- Verify a sender in SES. A new SES account only sends to verified addresses.

## Deploy (in `infra/`)
1. `yarn install`, then `yarn install` in `../apps/api` (the functions are built from it).
2. `yarn diff -c webOrigin=https://<web address> -c alarmEmail=<you> -c mailFrom=<sender>`: read it.
3. `yarn deploy` with the same `-c` values. Always give all of them: a missing one removes what it made.
4. Run the migrations: `aws codebuild start-build --project-name <MigrationProject output>` and check it succeeded.
5. In Secrets Manager, open the secret from `AppSecretName` and enter the Stripe **test** keys.
6. In Stripe, add a webhook to `<ApiUrl>/v1/webhooks/stripe` (payment_intent.succeeded and .payment_failed) and put
   its signing secret in the same secret. Functions read secrets when they start: change any function setting or
   redeploy to start new ones.
7. Host the web app (for example Amplify Hosting) with `API_URL=<ApiUrl>` and `SITE_URL=<web address>`.
8. Confirm the alarm subscription email.

The demo catalog is not loaded by any of these steps.

## Roll back
Deploy the previous commit. Migrations are not undone: only make changes the previous code can live with
(add first, remove in a later release).

## Remove it
Deletion protection is on, on purpose: turn off termination protection (stack) and deletion protection (database),
then `yarn cdk destroy`. The cart table and a database snapshot stay: delete them by hand.

## Alarms
First look: the CloudWatch logs of the function, searched by the `requestId` a user reports.

### api5xx
Check the Api function's errors. Database down or out of connections? A bad release: roll back.
### apislow
X-Ray shows which part is slow. Look at database CPU and cold starts.
### apierrors
As api5xx. Also settings errors at start-up ("Invalid configuration").
### publishererrors
Events stay in the outbox table and are sent when it works again. Nothing is lost.
### sweepererrors
Unpaid orders keep their stock until it runs again.
### mailererrors
Is the sender verified in SES? SES sandbox? Failed messages are retried, then go to the dead-letter queue.
### deadletters
Read a message in the dead-letter queue, find its error in the Mailer logs, fix the cause, then **Start DLQ redrive**
in the SQS console.
### queueold
The Mailer is not keeping up or not running.
### databasebusy
Look for slow queries. Too many Lambda copies means too many connections: consider RDS Proxy.
### databasefull
Increase the storage; look at what grows (outbox, webhook_event, audit_log have no clean-up).
### slowpages
Visitors' LCP is above 2.5 s. Compare with the last release; check image sizes and API latency.

## Security incidents
- **A secret leaked:** rotate it in its source (Stripe, Secrets Manager), start new functions. A new `JWT_SECRET`
  ends all access tokens within their 15 minutes; refresh sessions are rows in `auth_session`.
- **A staff account is misused:** set its role to CUSTOMER (works at once) and read the audit log.
