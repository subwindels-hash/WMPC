import { z, ZodError } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  APP_PORT: z.coerce.number().default(5000),
  FRONTEND_URL: z.string().url().default('http://localhost:3000'),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().optional(),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRY: z.string().default('15m'),
  JWT_REFRESH_EXPIRY: z.string().default('7d'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().email().optional(),
});

export type EnvConfig = z.infer<typeof envSchema>;

let parsed: EnvConfig;

export function validateEnv(): EnvConfig {
  try {
    parsed = envSchema.parse(process.env);
    return parsed;
  } catch (error) {
    if (error instanceof ZodError) {
      const issues = error.issues.map(
        (i) => `  • ${i.path.join('.')}: ${i.message}`
      );
      console.error('❌ Invalid environment variables:\n' + issues.join('\n'));
      process.exit(1);
    }
    throw error;
  }
}

export const env: EnvConfig = new Proxy({} as EnvConfig, {
  get(_target, prop) {
    if (!parsed) parsed = validateEnv();
    return parsed[prop as keyof EnvConfig];
  },
});
