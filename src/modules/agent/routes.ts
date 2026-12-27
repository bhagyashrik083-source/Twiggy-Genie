import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { chat } from "./service.js";

const chatSchema = z.object({
  message: z.string().trim().min(1).max(2000),
});

export const agentRouter = Router();
agentRouter.use(requireAuth);

agentRouter.post("/chat", async (req, res, next) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Message must be between 1 and 2,000 characters", details: parsed.error.issues });
    return;
  }
  try {
    res.json(await chat(req.user!, parsed.data.message));
  } catch (error) {
    next(error);
  }
});
