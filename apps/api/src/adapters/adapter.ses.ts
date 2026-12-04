// Real email, with Amazon SES. A new SES account is in the "sandbox": it only sends to verified addresses.
import { SendEmailCommand, SESv2Client } from "@aws-sdk/client-sesv2";
import type { Mailer } from "./adapter.mail.js";

export function sesMailer(from: string): Mailer {
  const client = new SESv2Client({});
  return async ({ to, subject, text }) => {
    await client.send(new SendEmailCommand({ FromEmailAddress: from, Destination: { ToAddresses: [to] }, Content: { Simple: { Subject: { Data: subject }, Body: { Text: { Data: text } } } } }));
  };
}
