import dotenv from "dotenv";
import Joi from "joi";

dotenv.config();

const envSchema = Joi.object({
  SUPABASE_URL: Joi.string().uri().required(),
  SUPABASE_KEY: Joi.string().required(),

  STRIPE_SECRET_KEY: Joi.string().required(),
  STRIPE_PUBLISHABLE_KEY: Joi.string().required(),

  DATABASE_URL: Joi.string().uri().required(),
  DIRECT_URL: Joi.string().uri().required(),
}).unknown();

const { error, value: envVars } = envSchema.validate(process.env);

if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

export const env = {  
  SUPABASE_URL: envVars.SUPABASE_URL,
  SUPABASE_KEY: envVars.SUPABASE_KEY,

  STRIPE_SECRET_KEY: envVars.STRIPE_SECRET_KEY,
  STRIPE_PUBLISHABLE_KEY: envVars.STRIPE_PUBLISHABLE_KEY,

  DATABASE_URL: envVars.DATABASE_URL,
  DIRECT_URL: envVars.DIRECT_URL,
};
