import { z } from 'zod';
import { app } from './app.js';
const config = z
    .object({
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    NODE_ENV: z
        .enum(['development', 'test', 'production'])
        .default('development'),
})
    .parse(process.env);
const server = app.listen(config.PORT, () => {
    console.info(`API listening on port ${config.PORT}`);
});
server.on('error', (error) => {
    console.error('API failed to start:', error.message);
    process.exitCode = 1;
});
for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => server.close());
}
