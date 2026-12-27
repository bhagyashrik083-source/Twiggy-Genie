import { createHash } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { pool } from "../database/pool.js";
import type { Diet } from "../modules/guardrails.js";

export type AuthUser = {
  id: string;
  email: string | null;
  diet: Diet;
  allergens: string[];
  city: string;
  budget: number | null;
};

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const bearer = req.header("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!bearer) {
    res.status(401).json({ error: "Bearer token required" });
    return;
  }
  try {
    const tokenHash = createHash("sha256").update(bearer).digest("hex");
    const result = await pool.query<AuthUser>(
      `SELECT u.id, u.email, u.diet, u.allergens, u.city, u.budget
       FROM auth_tokens t JOIN users u ON u.id = t.user_id
       WHERE t.token_hash = $1 AND t.expires_at > now()`,
      [tokenHash],
    );
    if (!result.rows[0]) {
      res.status(401).json({ error: "Invalid or expired bearer token" });
      return;
    }
    req.user = result.rows[0];
    next();
  } catch (error) {
    next(error);
  }
}
