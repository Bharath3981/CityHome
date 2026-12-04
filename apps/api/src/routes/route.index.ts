// Every route is mounted here, under the version of the API.
import { Router } from "express";
import * as healthController from "../controllers/controller.health.js";

export const v1Router = Router();

v1Router.get("/health", healthController.health);
