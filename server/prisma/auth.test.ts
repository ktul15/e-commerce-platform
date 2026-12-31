import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import { compare } from 'bcryptjs';
import request from 'supertest';
import session from 'express-session';
import { createApp } from '../src/app.js';
import {
  authRouter,
  requireOwner,
  requireRole,
  requireUser,
} from '../src/auth/auth.js';
import { configSchema } from '../src/config.js';
import { createSessionStore } from '../src/security/session.js';
import { testDatabaseTarget } from './seed-safety.js';

test('authentication persists, rotates and invalidates sessions and enforces authoritative permissions', async () => {
  const url = process.env.TEST_DATABASE_URL;
  testDatabaseTarget(url, process.env.DATABASE_URL);
  assert.ok(url);
  execFileSync(
    process.execPath,
    ['../node_modules/prisma/build/index.js', 'migrate', 'deploy'],
    {
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'inherit',
    },
  );
  const config = configSchema.parse({
    DATABASE_URL: url,
    SESSION_SECRET: 'synthetic-auth-integration-secret',
    APP_ORIGIN: 'http://127.0.0.1:5173',
    NODE_ENV: 'test',
  });
  const db = new PrismaClient({ datasources: { db: { url } } });
  const sessions = createSessionStore(config);
  const app = createApp(config, sessions.store, (app) => {
    app.use('/api/auth', authRouter(db, config));
    app.get(
      '/api/test/admin',
      requireUser(db),
      requireRole('ADMIN'),
      (_req, res) => res.json({ ok: true }),
    );
    app.get(
      '/api/test/own-resource',
      requireUser(db),
      requireOwner((res) => res.locals.user.id),
      (_req, res) => res.json({ ok: true }),
    );
    app.get(
      '/api/test/owner',
      requireUser(db),
      requireOwner(() => 'different-owner'),
      (_req, res) => res.json({ ok: true }),
    );
  });
  const agent = request.agent(app);
  const email = `auth-${randomUUID()}@example.test`;
  const password = 'SyntheticPassword!2026';
  const sessionIds = new Set<string>();
  const remember = (response: { headers: Record<string, unknown> }) => {
    const cookies = response.headers['set-cookie'] as string[] | undefined;
    for (const cookie of cookies ?? []) {
      const value = decodeURIComponent(
        cookie.split(';')[0].split('=').slice(1).join('='),
      );
      if (value.startsWith('s:'))
        sessionIds.add(value.slice(2, value.lastIndexOf('.')));
    }
  };
  try {
    assert.equal((await agent.get('/api/test/own-resource')).status, 401);
    assert.equal((await agent.get('/api/auth/me')).status, 401);
    const anonymous = await agent.get('/api/auth/csrf');
    remember(anonymous);
    for (const body of [
      { email: 'invalid', password, name: 'Test' },
      { email, password: 'short', name: 'Test' },
      { email, password: '😀'.repeat(19), name: 'Test' },
      { email, password, name: ' ' },
    ]) {
      assert.equal(
        (await agent.post('/api/auth/register').send(body)).status,
        400,
      );
    }
    const registered = await agent.post('/api/auth/register').send({
      email: ` ${email.toUpperCase()} `,
      password,
      name: ' Test ',
      role: 'ADMIN',
    });
    remember(registered);
    assert.equal(registered.status, 201);
    assert.equal(registered.body.user.role, 'CUSTOMER');
    assert.equal(registered.body.user.email, email);
    assert.equal(registered.body.user.name, 'Test');
    assert.equal(registered.body.user.passwordHash, undefined);
    assert.notDeepEqual(
      registered.headers['set-cookie'],
      anonymous.headers['set-cookie'],
    );
    const stored = await db.user.findUniqueOrThrow({ where: { email } });
    assert.notEqual(stored.passwordHash, password);
    assert.equal(await compare(password, stored.passwordHash), true);
    assert.equal((await agent.get('/api/auth/me')).body.user.id, stored.id);
    assert.equal((await agent.get('/api/test/admin')).status, 403);
    assert.equal((await agent.get('/api/test/owner')).status, 403);
    assert.equal((await agent.get('/api/test/own-resource')).status, 200);
    await db.user.update({ where: { email }, data: { role: 'ADMIN' } });
    assert.equal((await agent.get('/api/test/admin')).status, 200);
    assert.equal((await agent.post('/api/auth/logout')).status, 403);
    const token = (await agent.get('/api/auth/csrf')).body.csrfToken;
    const logout = await agent
      .post('/api/auth/logout')
      .set('X-CSRF-Token', token);
    assert.equal(logout.status, 204);
    assert.match(logout.headers['set-cookie'][0], /Expires=Thu, 01 Jan 1970/);
    assert.equal((await agent.get('/api/auth/me')).status, 401);
    const replay = await request(app)
      .get('/api/auth/me')
      .set('Cookie', registered.headers['set-cookie'][0].split(';')[0]);
    assert.equal(replay.status, 401);
    assert.equal(
      (
        await request(app)
          .post('/api/auth/register')
          .send({ email, password, name: 'Duplicate' })
      ).status,
      409,
    );
    for (const body of [
      { email, password: 'WrongPassword!' },
      { email: 'missing@example.test', password },
    ]) {
      assert.equal(
        (await agent.post('/api/auth/login').send(body)).status,
        401,
      );
    }
    const login = await agent
      .post('/api/auth/login')
      .send({ email, password, role: 'CUSTOMER' });
    remember(login);
    assert.equal(login.status, 200);
    assert.equal(login.body.user.role, 'ADMIN');
    assert.equal(login.body.user.passwordHash, undefined);
    assert.equal((await agent.get('/api/auth/me')).status, 200);
    assert.notEqual((await agent.get('/api/auth/csrf')).body.csrfToken, token);
    // Fail the first write but allow retries: a 500 must never create a session.
    class FailOnceStore extends session.MemoryStore {
      writes = 0;
      override set(
        sid: string,
        data: session.SessionData,
        callback?: (error?: unknown) => void,
      ) {
        this.writes += 1;
        if (this.writes === 1)
          return setImmediate(() =>
            callback?.(new Error('synthetic-save-failure')),
          );
        super.set(sid, data, callback);
      }
    }
    for (const path of ['login', 'register']) {
      const store = new FailOnceStore();
      const failingApp = createApp(config, store, (app) =>
        app.use('/api/auth', authRouter(db, config)),
      );
      const failedEmail = `failure-${randomUUID()}@example.test`;
      try {
        const failed = await request(failingApp)
          .post(`/api/auth/${path}`)
          .send({
            email: path === 'login' ? email : failedEmail,
            password,
            name: 'Failure Test',
          });
        assert.equal(failed.status, 500);
        assert.equal(failed.headers['set-cookie'], undefined);
        assert.equal(store.writes, 1);
        const saved = await new Promise<Record<
          string,
          session.SessionData
        > | null>((resolve, reject) =>
          store.all((error, data) =>
            error
              ? reject(error)
              : resolve(data as Record<string, session.SessionData> | null),
          ),
        );
        assert.equal(Object.keys(saved ?? {}).length, 0);
      } finally {
        await db.user.deleteMany({ where: { email: failedEmail } });
      }
    }
    await db.user.delete({ where: { email } });
    assert.equal((await agent.get('/api/auth/me')).status, 401);
  } finally {
    await db.user.deleteMany({ where: { email } });
    for (const sid of sessionIds) {
      await new Promise<void>((resolve, reject) =>
        sessions.store.destroy(sid, (error) =>
          error ? reject(error) : resolve(),
        ),
      );
    }
    await sessions.close();
    await db.$disconnect();
  }
});
