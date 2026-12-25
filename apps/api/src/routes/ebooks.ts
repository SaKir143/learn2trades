import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { sendApiError } from "../middleware/error.js";

export const ebooksRouter = Router();

ebooksRouter.get("/:assetId", requireAuth, (_request, response) => {
  sendApiError(response, 501, "Add entitlement checks before serving a private ebook file");
});
