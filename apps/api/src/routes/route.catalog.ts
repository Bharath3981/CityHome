import { Router } from "express";
import * as catalogController from "../controllers/controller.catalog.js";

export const catalogRouter = Router();

catalogRouter.get("/categories", catalogController.categories);
catalogRouter.get("/products", catalogController.products);
catalogRouter.get("/products/:number", catalogController.product);
catalogRouter.get("/products/:number/availability", catalogController.availability);
