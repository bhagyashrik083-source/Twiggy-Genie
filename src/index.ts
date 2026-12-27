import "dotenv/config";
import cors from "cors";
import express from "express";
import { pool } from "./database/pool.js";
import { authRouter, evalRouter } from "./modules/auth/routes.js";
import { agentRouter } from "./modules/agent/routes.js";
import { commerceRouter } from "./modules/commerce/routes.js";
import { mcpRouter } from "./modules/mcp/server.js";

const app = express();
const port = Number(process.env.PORT || 3000);
const allowedOrigin = process.env.WEB_ORIGIN || "http://localhost:5173";

app.use(cors({ origin: allowedOrigin, allowedHeaders: ["Content-Type", "Authorization", "Mcp-Session-Id", "Mcp-Protocol-Version"], exposedHeaders: ["Mcp-Session-Id"] }));
app.use(express.json({ limit: "256kb" }));

app.get("/api/health", async (_req, res, next) => {
  try {
    const result = await pool.query("SELECT current_database() AS database, now() AS time");
    res.json({ status: "ok", database: result.rows[0].database });
  } catch (error) {
    next(error);
  }
});

app.use("/api/auth", authRouter);
app.use("/api/eval", evalRouter);
app.use("/api", commerceRouter);
app.use("/api/agent", agentRouter);
app.use("/mcp", mcpRouter);

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const issue = error as { status?: number; message?: string };
  const status = Number.isInteger(issue.status) && issue.status! >= 400 && issue.status! <= 599 ? issue.status! : 500;
  if (status >= 500) console.error("Request failed:", issue.message || error);
  res.status(status).json({ error: status === 500 ? "Internal server error" : issue.message || "Request failed" });
});

const server = app.listen(port, () => {
  console.log(`Twiggy Genie API listening on http://localhost:${port}`);
});

async function shutdown() {
  server.close();
  await pool.end();
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
