import session from 'express-session';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from './app.js';
import { configSchema } from './config.js';
import { ApiError } from './shared/errors.js';
import {
  idSchema,
  paginationSchema,
  quantitySchema,
  validate,
} from './shared/validation.js';
import {
  destroySession,
  establishSession,
  requireSession,
  sessionCookieName,
} from './security/session.js';

const config = configSchema.parse({
  DATABASE_URL: 'postgresql://localhost/hearth_home_test',
  SESSION_SECRET: 'synthetic-test-secret-with-32-characters',
  APP_ORIGIN: 'http://127.0.0.1:5173',
  NODE_ENV: 'test',
});
function fixture() {
  return createApp(config, new session.MemoryStore(), (app) => {
    app.post('/api/test/login', async (req, res) => {
      await establishSession(req, 'synthetic-user');
      res.json({ ok: true });
    });
    app.post('/api/test/logout', requireSession, async (req, res) => {
      await destroySession(req);
      res
        .clearCookie(sessionCookieName, {
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
        })
        .sendStatus(204);
    });
    app.post('/api/test/mutation', requireSession, (_req, res) =>
      res.json({ ok: true }),
    );
    app.get('/api/test/private', requireSession, (req, res) =>
      res.json({ userId: req.session.userId }),
    );
    app.post(
      '/api/test/validate/:id',
      validate({
        params: z.strictObject({ id: idSchema }),
        body: z.strictObject({ quantity: quantitySchema }),
        query: paginationSchema,
      }),
      (_req, res) => res.json(res.locals.validated),
    );
    app.get('/api/test/error/:status', (req) => {
      throw new ApiError(Number(req.params.status) as 401 | 403 | 409);
    });
    app.get('/api/test/uri-failure', () => {
      throw new URIError('synthetic-internal-uri-error');
    });
    app.get('/api/test/failure', () => {
      throw new Error('secret-password and stack trace');
    });
  });
}

describe('API security foundations', () => {
  it('keeps health stateless and returns consistent safe errors', async () => {
    const app = fixture();
    const health = await request(app).get('/api/health');
    expect(health.body).toEqual({ status: 'ok' });
    expect(health.headers['set-cookie']).toBeUndefined();
    expect(health.headers['x-powered-by']).toBeUndefined();
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    for (const [path, status, code] of [
      ['/api/missing', 404, 'NOT_FOUND'],
      ['/api/test/error/401', 401, 'UNAUTHENTICATED'],
      ['/api/test/error/403', 403, 'FORBIDDEN'],
      ['/api/test/error/409', 409, 'CONFLICT'],
      ['/api/test/failure', 500, 'INTERNAL_ERROR'],
    ] as const) {
      const response = await request(app).get(path);
      expect(response.status).toBe(status);
      expect(response.body.error.code).toBe(code);
      expect(JSON.stringify(response.body)).not.toMatch(
        /secret-password|stack/,
      );
    }
  });
  it('rejects malformed, oversized, unsupported bodies and encodings', async () => {
    const app = fixture();
    const malformed = await request(app)
      .post('/api/missing')
      .set('Content-Type', 'application/json')
      .send('{');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('INVALID_REQUEST');
    expect(
      (
        await request(app)
          .post('/api/missing')
          .send({ data: 'x'.repeat(17000) })
      ).status,
    ).toBe(413);
    expect(
      (await request(app).post('/api/missing').type('form').send('name=Test'))
        .status,
    ).toBe(415);
    expect(
      (
        await request(app)
          .post('/api/missing')
          .set('Content-Type', 'application/json; charset=unsupported')
          .send('{}')
      ).status,
    ).toBe(415);
  });
  it('returns safe JSON 400 for malformed encoded route parameters', async () => {
    const app = fixture();
    for (const parameter of ['%ZZ', '%E0%A4%A', '%FF']) {
      const response = await request(app).get(`/api/test/error/${parameter}`);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: { code: 'INVALID_REQUEST', message: 'Invalid request body.' },
      });
    }
    const internal = await request(app).get('/api/test/uri-failure');
    expect(internal.status).toBe(500);
    expect(internal.body.error.code).toBe('INTERNAL_ERROR');
  });
  it('validates UUIDs, strict bodies and bounded pagination/quantities', async () => {
    const app = fixture();
    const path = '/api/test/validate/10000000-0000-4000-8000-000000000001';
    const valid = await request(app).post(path).send({ quantity: 99 });
    expect(valid.status).toBe(200);
    expect(valid.body.query).toEqual({ page: 1, pageSize: 20 });
    for (const quantity of [0, -1, 100, 1.5, '1', null]) {
      expect((await request(app).post(path).send({ quantity })).status).toBe(
        400,
      );
    }
    expect(
      (await request(app).post(path).send({ quantity: 1, role: 'ADMIN' }))
        .status,
    ).toBe(400);
    expect(
      (await request(app).post('/api/test/validate/bad').send({ quantity: 1 }))
        .status,
    ).toBe(400);
    for (const query of [
      'page=0',
      'page=10001',
      'page=1.5',
      'pageSize=101',
      'page=1&page=2',
      'page[x]=1',
      'page=1e2',
    ]) {
      expect(
        (await request(app).post(`${path}?${query}`).send({ quantity: 1 }))
          .status,
      ).toBe(400);
    }
  });
  it('rotates sessions, enforces CSRF and invalidates logout', async () => {
    const app = fixture();
    const agent = request.agent(app);
    expect((await agent.get('/api/test/private')).status).toBe(401);
    const initial = await agent.get('/api/auth/csrf');
    expect(initial.headers['cache-control']).toBe('no-store');
    const cookie = initial.headers['set-cookie'][0];
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).not.toContain('Secure');
    const login = await agent.post('/api/test/login').send({});
    expect(login.headers['set-cookie'][0].split(';')[0]).not.toBe(
      cookie.split(';')[0],
    );
    const token = (await agent.get('/api/auth/csrf')).body.csrfToken;
    expect(token).not.toBe(initial.body.csrfToken);
    expect((await agent.get('/api/test/private')).body.userId).toBe(
      'synthetic-user',
    );
    for (const invalid of [
      undefined,
      'bad',
      initial.body.csrfToken,
      'é'.repeat(64),
    ]) {
      let mutation = agent.post('/api/test/mutation').send({});
      if (invalid) mutation = mutation.set('X-CSRF-Token', invalid);
      expect((await mutation).status).toBe(403);
    }
    expect(
      (
        await agent
          .post('/api/test/mutation')
          .set('X-CSRF-Token', token)
          .send({})
      ).status,
    ).toBe(200);
    expect(
      (
        await agent
          .post('/api/test/mutation')
          .set('Origin', 'https://attacker.test')
          .set('X-CSRF-Token', token)
          .send({})
      ).status,
    ).toBe(403);
    const oldCookie = login.headers['set-cookie'][0].split(';')[0];
    expect(
      (await agent.post('/api/test/logout').set('X-CSRF-Token', token).send({}))
        .status,
    ).toBe(204);
    expect(
      (await request(app).get('/api/test/private').set('Cookie', oldCookie))
        .status,
    ).toBe(401);
  });
  it('rejects cross-site anonymous mutations and forged cookies', async () => {
    const app = fixture();
    expect(
      (
        await request(app)
          .post('/api/test/login')
          .set('Origin', 'https://attacker.test')
          .send({})
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post('/api/test/login')
          .set('Sec-Fetch-Site', 'cross-site')
          .send({})
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get('/api/test/private')
          .set('Cookie', 'hearth.sid=forged')
      ).status,
    ).toBe(401);
  });
  it('sets production Secure cookies only over trusted HTTPS', async () => {
    const app = createApp(
      {
        ...config,
        NODE_ENV: 'production',
        APP_ORIGIN: 'https://shop.example.test',
        TRUST_PROXY_HOPS: 1,
      },
      new session.MemoryStore(),
    );
    expect(
      (await request(app).get('/api/auth/csrf')).headers['set-cookie'],
    ).toBeUndefined();
    const response = await request(app)
      .get('/api/auth/csrf')
      .set('X-Forwarded-Proto', 'https');
    expect(response.headers['set-cookie'][0]).toContain('Secure');
    expect(response.headers['set-cookie'][0]).toContain('HttpOnly');
  });
  it('throttles login including malformed attempts with safe JSON and retry headers', async () => {
    const app = fixture();
    for (let count = 0; count < 10; count++) {
      expect(
        (
          await request(app)
            .post('/api/auth/login')
            .set('Content-Type', 'application/json')
            .send('{')
        ).status,
      ).toBe(400);
    }
    const response = await request(app).post('/api/auth/login').send({});
    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe('RATE_LIMITED');
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
  });
  it('throttles registration before validation independently of login', async () => {
    const app = fixture();
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect(
        (
          await request(app)
            .post('/api/auth/register')
            .set('Content-Type', 'application/json')
            .send('{')
        ).status,
      ).toBe(400);
    }
    const blocked = await request(app).post('/api/auth/register').send({});
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    expect((await request(app).post('/api/auth/login').send({})).status).toBe(
      404,
    );
  });
  it('fails safely before responding when anonymous or existing session saves fail', async () => {
    class FailingSaveStore extends session.MemoryStore {
      override set(
        _sid: string,
        _session: session.SessionData,
        callback?: (error?: unknown) => void,
      ) {
        setImmediate(() => callback?.(new Error('database-password')));
      }
      override touch(
        _sid: string,
        _session: session.SessionData,
        _callback?: () => void,
      ) {
        throw new Error('A failed session must not be touched.');
      }
    }
    const store = new FailingSaveStore();
    const app = createApp(config, store);
    const good = await request(fixture()).get('/api/auth/csrf');
    const cookie = good.headers['set-cookie'][0].split(';')[0];
    const signedId = decodeURIComponent(cookie.slice(cookie.indexOf('=') + 1));
    const sid = signedId.slice(2, signedId.lastIndexOf('.'));
    await new Promise<void>((resolve, reject) =>
      session.MemoryStore.prototype.set.call(
        store,
        sid,
        {
          cookie: {
            originalMaxAge: 60000,
            expires: new Date(Date.now() + 60000),
            httpOnly: true,
            path: '/',
          },
          userId: 'synthetic-user',
          csrfToken: good.body.csrfToken,
        } as session.SessionData,
        (error?: unknown) => (error ? reject(error) : resolve()),
      ),
    );
    for (const existingCookie of [undefined, cookie]) {
      let pending = request(app).get('/api/auth/csrf');
      if (existingCookie) pending = pending.set('Cookie', existingCookie);
      const response = await pending;
      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred.',
        },
      });
      expect(response.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(response.body)).not.toMatch(
        /database-password|csrfToken|stack/,
      );
    }
  });
  it('fails closed when session loading fails', async () => {
    class FailingStore extends session.MemoryStore {
      override get(_sid: string, callback: (error: unknown) => void) {
        callback(new Error('database-password'));
      }
    }
    const good = await request(fixture()).get('/api/auth/csrf');
    const app = createApp(config, new FailingStore());
    const response = await request(app)
      .get('/api/auth/csrf')
      .set('Cookie', good.headers['set-cookie'][0].split(';')[0]);
    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(response.body)).not.toContain('database-password');
  });
});

describe('startup configuration', () => {
  it('reports malformed origins as validation failures without throwing', () => {
    for (const origin of ['not-a-url-with-secret', 'http://[invalid', '']) {
      const result = configSchema.safeParse({ ...config, APP_ORIGIN: origin });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(
          result.error.issues.some((issue) => issue.path[0] === 'APP_ORIGIN'),
        ).toBe(true);
      }
    }
  });
  it('requires server secrets, a database and a valid exact origin', () => {
    for (const changes of [
      { SESSION_SECRET: '' },
      { DATABASE_URL: undefined },
      { APP_ORIGIN: 'http://shop.test/path' },
      { NODE_ENV: 'production' },
      { TRUST_PROXY_HOPS: 2 },
    ]) {
      expect(configSchema.safeParse({ ...config, ...changes }).success).toBe(
        false,
      );
    }
  });
});
