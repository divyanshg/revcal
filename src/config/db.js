import pg from "pg";
import { env } from "./env.js";

const { Pool } = pg;

// Single shared pool — imported by routes, jobs, and server
const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export default pool;
