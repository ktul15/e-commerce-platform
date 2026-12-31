import { z } from 'zod';

export const configSchema = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    DATABASE_URL: z.url().refine((value) => /^postgres(ql)?:/.test(value)),
    SESSION_SECRET: z.string().min(32),
    APP_ORIGIN: z.url().refine((value) => {
      if (!URL.canParse(value)) return false;
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) && url.origin === value;
    }),
    // Set only for a deployment with exactly one trusted reverse proxy.
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(1).default(0),
  })
  .superRefine((config, context) => {
    if (
      config.NODE_ENV === 'production' &&
      !config.APP_ORIGIN.startsWith('https://')
    ) {
      context.addIssue({
        code: 'custom',
        path: ['APP_ORIGIN'],
        message: 'Production requires HTTPS.',
      });
    }
  });
export type Config = z.infer<typeof configSchema>;
