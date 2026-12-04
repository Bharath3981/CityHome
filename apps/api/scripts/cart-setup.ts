// Creates the cart table in DynamoDB Local.   yarn cart:setup
import { env } from "../src/config/env.js";
import * as cartRepo from "../src/repos/repo.cart.js";

void cartRepo.ensureTable().then(() => {
  console.log(`Cart table ready: ${env.CART_TABLE}`);
  cartRepo.close();
});
