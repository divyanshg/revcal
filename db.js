import { createClient } from "@supabase/supabase-js";
import { env } from "./env.js";

// Create a single supabase client for interacting with your database
// Use service role key for backend operations, anon key as fallback
const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_KEY);

export default supabase;
