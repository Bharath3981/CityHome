import { PrismaClient } from "@prisma/client";
import { seedDemo } from "./seed-demo.js";

const db = new PrismaClient();
seedDemo(db)
  .then(async () => console.log(`Demo catalog: ${await db.product.count()} products, ${await db.variant.count()} variants`))
  .finally(() => db.$disconnect());
