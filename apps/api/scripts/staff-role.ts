// Gives an existing account a role: yarn staff:role someone@example.test MANAGER
import { db } from "../src/repos/repo.client.js";

const [email, role] = process.argv.slice(2);
if (!email || !["CUSTOMER", "STAFF", "MANAGER", "ADMIN"].includes(role ?? "")) {
  console.error("Use: yarn staff:role <email> CUSTOMER|STAFF|MANAGER|ADMIN");
  process.exitCode = 1;
} else {
  const { count } = await db.app_user.updateMany({ where: { email: email.toLowerCase() }, data: { role } });
  console.log(count ? `${email} is now ${role}.` : "There is no account with that email.");
  if (!count) process.exitCode = 1;
}
await db.$disconnect();
