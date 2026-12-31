import express, { type Express } from 'express';
import type { Store } from 'express-session';
import type { Config } from './config.js';
import { ApiError, handleError, notFound } from './shared/errors.js';
import {
  csrfProtection,
  csrfToken,
  sessionMiddleware,
} from './security/session.js';
import { loginThrottle, registrationThrottle } from './security/throttle.js';

export function createApp(
  config: Config,
  store: Store,
  registerRoutes?: (app: Express) => void,
) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY_HOPS);
  app.use((_request, response, next) => {
    response.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.get('/api/health', (_request, response) =>
    response.json({ status: 'ok' }),
  );
  // Throttle before parsing so invalid bodies still count toward the limit.
  app.post('/api/auth/login', loginThrottle());
  app.post('/api/auth/register', registrationThrottle());
  app.use('/api', (request, _response, next) => {
    const hasBody =
      request.headers['transfer-encoding'] ||
      Number(request.headers['content-length']) > 0;
    next(
      hasBody && !request.is('application/json')
        ? new ApiError(415)
        : undefined,
    );
  });
  app.use(express.json({ limit: '16kb' }));
  app.use(
    '/api',
    sessionMiddleware(config, store),
    csrfProtection(config.APP_ORIGIN),
  );
  app.get('/api/auth/csrf', csrfToken);
  registerRoutes?.(app);
  app.use(notFound);
  app.use(handleError);
  return app;
}
