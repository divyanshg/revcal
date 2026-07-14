import dotenv from "dotenv";
import Joi from "joi";

dotenv.config();

const envSchema = Joi.object({
  STRIPE_SECRET_KEY: Joi.string().required(),

  DATABASE_URL: Joi.string().uri().required(),
  DIRECT_URL: Joi.string().uri().optional(),
}).unknown();

const { error, value: envVars } = envSchema.validate(process.env);

if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

export const env = {
  STRIPE_SECRET_KEY: envVars.STRIPE_SECRET_KEY,
  DATABASE_URL: envVars.DATABASE_URL,
};
