import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";

export const ebooksRouter = Router();

ebooksRouter.get("/:assetId", requireAuth, (_request, response) => {
  response.status(501).json({
    error: "Add entitlement checks before serving a private ebook file",
  });
});

