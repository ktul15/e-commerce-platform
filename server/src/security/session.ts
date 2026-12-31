import { randomBytes, timingSafeEqual } from 'node:crypto';
import session, { type Store } from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import pg from 'pg';
import type { Request, RequestHandler } from 'express';
import type { Config } from '../config.js';
import { ApiError } from '../shared/errors.js';

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    csrfToken?: string;
  }
}
export const sessionCookieName = 'hearth.sid';
export function sessionMiddleware(config: Config, store: Store) {
  return session({
    name: sessionCookieName,
    secret: config.SESSION_SECRET,
    store,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: config.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 8 * 60 * 60 * 1000,
      path: '/',
    },
  });
}
export function createSessionStore(config: Config) {
  const pool = new pg.Pool({
    connectionString: config.DATABASE_URL,
    connectionTimeoutMillis: 5000,
  });
  pool.on('error', () => console.error('Session database connection failed.'));
  const PgStore = connectPgSimple(session);
  const store = new PgStore({
    pool,
    schemaName: 'public',
    tableName: 'Session',
    createTableIfMissing: false,
    errorLog: () => console.error('Session storage operation failed.'),
  });
  return {
    store,
    async close() {
      store.close();
      await pool.end();
    },
  };
}
export const csrfToken: RequestHandler = async (request, response) => {
  request.session.csrfToken ??= randomBytes(32).toString('hex');
  try {
    await new Promise<void>((resolve, reject) =>
      request.session.save((error) => (error ? reject(error) : resolve())),
    );
  } catch (error) {
    // Prevent automatic save/touch or cookie issuance after a failed write.
    Reflect.deleteProperty(request, 'session');
    throw error;
  }
  response
    .set('Cache-Control', 'no-store')
    .json({ csrfToken: request.session.csrfToken });
};
export function csrfProtection(origin: string): RequestHandler {
  return (request, _response, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next();
    // Exact origin checks also protect login/registration from cross-site form submissions.
    if (
      (request.get('Origin') && request.get('Origin') !== origin) ||
      request.get('Sec-Fetch-Site') === 'cross-site'
    ) {
      return next(new ApiError(403));
    }
    if (request.session.userId) {
      const expected = request.session.csrfToken;
      const supplied = request.get('X-CSRF-Token');
      if (
        !expected ||
        !supplied ||
        Buffer.byteLength(supplied) !== Buffer.byteLength(expected) ||
        !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))
      ) {
        return next(new ApiError(403));
      }
    }
    next();
  };
}
// Auth handlers must call this after verifying credentials: rotate both SID and CSRF token.
export async function establishSession(request: Request, userId: string) {
  try {
    await new Promise<void>((resolve, reject) =>
      request.session.regenerate((error) =>
        error ? reject(error) : resolve(),
      ),
    );
    request.session.userId = userId;
    request.session.csrfToken = randomBytes(32).toString('hex');
    await new Promise<void>((resolve, reject) =>
      request.session.save((error) => (error ? reject(error) : resolve())),
    );
  } catch (error) {
    // Prevent express-session from retrying the failed authentication write.
    Reflect.deleteProperty(request, 'session');
    throw error;
  }
}
export async function destroySession(request: Request) {
  await new Promise<void>((resolve, reject) =>
    request.session.destroy((error) => (error ? reject(error) : resolve())),
  );
}
export const requireSession: RequestHandler = (request, _response, next) => {
  next(request.session.userId ? undefined : new ApiError(401));
};
