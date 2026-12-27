import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Router } from "express";
import type { PoolClient } from "pg";
import { z } from "zod";
import { pool } from "../../database/pool.js";
import { requireAuth } from "../../middleware/auth.js";

const scrypt = promisify(scryptCallback);
const profileSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.string().trim().min(1).max(40)).default([]),
  city: z.string().trim().min(1).max(80),
  budget: z.number().int().min(0).max(100000).nullable().optional(),
});
const signupSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(10).max(200),
  profile: profileSchema,
});
const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200),
});

export async function issueToken(userId: string, client?: PoolClient): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const ttlDays = Number(process.env.TOKEN_TTL_DAYS || 30);
  if (!Number.isInteger(ttlDays) || ttlDays < 1 || ttlDays > 365) throw new Error("TOKEN_TTL_DAYS must be between 1 and 365");
  await (client ?? pool).query(
    "INSERT INTO auth_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, now() + ($3 * interval '1 day'))",
    [tokenHash, userId, ttlDays],
  );
  return token;
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = (await scrypt(password, Buffer.from(saltHex, "hex"), expected.length)) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export const authRouter = Router();
export const evalRouter = Router();

authRouter.post("/signup", async (req, res, next) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid signup details", details: parsed.error.issues });
    return;
  }
  const { email, password, profile } = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const userId = randomUUID();
    await client.query(
      `INSERT INTO users (id, email, password_hash, diet, allergens, city, budget)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [userId, email.toLowerCase(), await hashPassword(password), profile.diet, profile.allergens.map((value) => value.toLowerCase()), profile.city, profile.budget ?? null],
    );
    const token = await issueToken(userId, client);
    await client.query("COMMIT");
    res.status(201).json({ token, user: { id: userId, email: email.toLowerCase(), ...profile } });
  } catch (error) {
    await client.query("ROLLBACK");
    if ((error as { code?: string }).code === "23505") {
      res.status(409).json({ error: "An account with this email already exists" });
      return;
    }
    next(error);
  } finally {
    client.release();
  }
});

authRouter.post("/login", async (req, res, next) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid login details" });
    return;
  }
  try {
    const result = await pool.query(
      "SELECT id, email, password_hash, diet, allergens, city, budget FROM users WHERE email = $1",
      [parsed.data.email.toLowerCase()],
    );
    const user = result.rows[0];
    if (!user || !(await verifyPassword(parsed.data.password, user.password_hash))) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }
    const token = await issueToken(user.id);
    const { password_hash: _passwordHash, ...safeUser } = user;
    res.json({ token, user: safeUser });
  } catch (error) {
    next(error);
  }
});

evalRouter.post("/token", async (req, res, next) => {
  const parsed = profileSchema.safeParse(req.body?.profile);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid profile", details: parsed.error.issues });
    return;
  }
  try {
    const profile = parsed.data;
    const userId = randomUUID();
    await pool.query(
      "INSERT INTO users (id, diet, allergens, city, budget) VALUES ($1,$2,$3,$4,$5)",
      [userId, profile.diet, profile.allergens.map((value) => value.toLowerCase()), profile.city, profile.budget ?? null],
    );
    res.status(201).json({ token: await issueToken(userId) });
  } catch (error) {
    next(error);
  }
});

authRouter.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

authRouter.patch("/me", requireAuth, async (req, res, next) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid profile", details: parsed.error.issues });
    return;
  }
  try {
    const profile = parsed.data;
    const result = await pool.query(
      `UPDATE users SET diet=$2, allergens=$3, city=$4, budget=$5
       WHERE id=$1 RETURNING id, email, diet, allergens, city, budget`,
      [req.user!.id, profile.diet, profile.allergens.map((value) => value.toLowerCase()), profile.city, profile.budget ?? null],
    );
    res.json({ user: result.rows[0] });
  } catch (error) {
    next(error);
  }
});
