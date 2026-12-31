import { PrismaClient } from '@prisma/client';
import { authRouter } from './auth/auth.js';
import { configSchema } from './config.js';
import { createApp } from './app.js';
import { createSessionStore } from './security/session.js';

const parsed = configSchema.safeParse(process.env);
if (!parsed.success) {
  console.error(
    'Invalid server configuration. Check:',
    [...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))].join(
      ', ',
    ),
  );
  process.exit(1);
}
const config = parsed.data;
const sessions = createSessionStore(config);
const db = new PrismaClient();
const app = createApp(config, sessions.store, (app) => {
  app.use('/api/auth', authRouter(db, config));
});
const server = app.listen(config.PORT, () => {
  console.info(`API listening on port ${config.PORT}`);
});
server.on('error', async () => {
  console.error('API failed to start.');
  process.exitCode = 1;
  await sessions.close();
  await db.$disconnect();
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () =>
    server.close(() => {
      void Promise.all([sessions.close(), db.$disconnect()]);
    }),
  );
}
