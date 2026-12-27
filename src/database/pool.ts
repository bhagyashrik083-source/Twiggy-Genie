import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;

export const pool = new Pool({
  connectionString,
  host: connectionString ? undefined : process.env.PGHOST,
  port: connectionString ? undefined : Number(process.env.PGPORT || 5432),
  database: connectionString ? undefined : process.env.PGDATABASE || "twiggy_genie",
  user: connectionString ? undefined : process.env.PGUSER,
  password: connectionString ? undefined : process.env.PGPASSWORD,
  ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: true } : undefined,
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error.message);
});
