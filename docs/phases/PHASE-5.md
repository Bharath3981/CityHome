# Phase 5: outbox, queue, worker and emails

**Status:** done for local running, 2026-12-04. EventBridge, Lambda, SES and Step Functions come with AWS (Phase 10).

## Goal
Slow or unreliable work (email) happens after the request, is never lost when something is down, and is retried.

## What was built

| Part | Files | What it does |
|---|---|---|
| Outbox | `repo.outbox`, `jobs/job.publish` | Events written with the order change are moved to the queue |
| Queue | `adapters/adapter.queue` | SQS API; ElasticMQ locally, with a dead-letter queue |
| Consumer | `jobs/job.consume` | Delete on success, retry with backoff on failure |
| Email | `jobs/job.order-email`, `adapters/adapter.mail` | Confirmed, cancelled, refunded; locally a file in `apps/api/.mail/` |
| Worker | `src/worker.ts` | Runs publisher and consumer |
| Remembering | migration `…_processed_message` | Which messages are already done |

```mermaid
flowchart LR
  API -- one transaction --> O[(orders + outbox)]
  P[publisher] -- reads unpublished --> O
  P --> Q[queue]
  Q --> C[email consumer]
  C --> M[email]
  C --> D[(processed_message)]
  Q -- after 5 failures --> DLQ[dead-letter queue]
```

## Ideas to explain
- **Why an outbox:** saving the order and sending a message are two systems. Without it, a crash between them loses
  the message, or sends one for an order that was rolled back.
- **At least once:** the publisher and the queue can both repeat a message, so the consumer records what it did.
- **`FOR UPDATE SKIP LOCKED`:** several publishers can run without taking the same rows.
- **Backoff with jitter:** 5, 10, 20… seconds, partly random, so a recovered mail server is not hit all at once.
- **Dead-letter queue:** a message that never works stops blocking, and waits for a person.
- **Email is sent first, recorded after:** a crash between the two repeats an email instead of losing it.

## Run it

```bash
docker compose up -d
```

```bash
cd apps/api && yarn install && yarn db:deploy && yarn worker
```

Read the emails in `apps/api/.mail/`. ElasticMQ keeps messages in memory: restarting it drops what was published but
not yet handled.

## Check it
`yarn test` in `apps/api` (needs ElasticMQ). The tests cover two publishers at once, a repeated message, a failing
mail server, and the dead-letter queue.

## Not done yet
- Real email (Amazon SES). The file mailer refuses to run in production.
- EventBridge, Lambda consumers, and **Step Functions** for fulfilment with compensation.
- Two workers handling two copies of one message at the very same moment could send two emails.
- An alarm on the dead-letter queue, and a way to send its messages again.
- Cleaning old `outbox` and `processed_message` rows.
- A link in the email that lets a guest see the order.

## Interview questions
1. What problem does the transactional outbox solve?
2. SQS delivers a message twice. What happens here?
3. What is the visibility timeout, and what if the work takes longer than it?
4. When does a message go to the dead-letter queue, and what do you do then?
5. When would you use Step Functions instead of a chain of queues?
6. SQS, SNS or EventBridge: how do you choose?
