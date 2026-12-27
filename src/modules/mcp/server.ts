import { randomUUID } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { AuthUser } from "../../middleware/auth.js";
import { requireAuth } from "../../middleware/auth.js";
import { registerTools } from "./tools.js";

export const mcpRouter = Router();
mcpRouter.use(requireAuth);

async function handleMcp(req: Request, res: Response, user: AuthUser) {
  const server = new McpServer({ name: "twiggy-genie", version: "1.0.0" });
  registerTools(server, user);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  await transport.handleRequest(req, res, req.body);
}

mcpRouter.post("/", async (req, res, next) => {
  try {
    await handleMcp(req, res, req.user!);
  } catch (error) {
    next(error);
  }
});

mcpRouter.get("/", async (req, res, next) => {
  try {
    await handleMcp(req, res, req.user!);
  } catch (error) {
    next(error);
  }
});

mcpRouter.delete("/", async (req, res, next) => {
  try {
    await handleMcp(req, res, req.user!);
  } catch (error) {
    next(error);
  }
});
