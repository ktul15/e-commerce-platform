import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import pg from 'pg';
import type { SessionData } from 'express-session';
import { configSchema } from '../src/config.js';
import { createSessionStore } from '../src/security/session.js';
import { testDatabaseTarget } from './seed-safety.js';

test('sessions persist across stores, expire and are destroyed in PostgreSQL', async () => {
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
    SESSION_SECRET: 'synthetic-session-integration-secret',
    APP_ORIGIN: 'http://127.0.0.1:5173',
    NODE_ENV: 'test',
  });
  const sid = randomUUID();
  const db = new pg.Pool({ connectionString: url });
  const first = createSessionStore(config);
  let second: ReturnType<typeof createSessionStore> | undefined;
  let firstClosed = false;
  const data = {
    cookie: {
      originalMaxAge: 60000,
      expires: new Date(Date.now() + 60000),
      httpOnly: true,
      path: '/',
    },
    userId: 'synthetic-user',
    csrfToken: 'synthetic-token',
  } as SessionData;
  try {
    await new Promise<void>((resolve, reject) =>
      first.store.set(sid, data, (error) =>
        error ? reject(error) : resolve(),
      ),
    );
    await first.close();
    firstClosed = true;
    second = createSessionStore(config);
    const store = second.store;
    const get = () =>
      new Promise<SessionData | null | undefined>((resolve, reject) =>
        store.get(sid, (error, value) =>
          error ? reject(error) : resolve(value),
        ),
      );
    const loaded = await get();
    assert.equal(loaded?.userId, data.userId);
    assert.equal(loaded?.csrfToken, data.csrfToken);
    await db.query(
      'UPDATE "Session" SET expire = NOW() - INTERVAL \'1 second\' WHERE sid = $1',
      [sid],
    );
    assert.equal(await get(), undefined);
    await new Promise<void>((resolve, reject) =>
      store.set(sid, data, (error) => (error ? reject(error) : resolve())),
    );
    await new Promise<void>((resolve, reject) =>
      store.destroy(sid, (error) => (error ? reject(error) : resolve())),
    );
    assert.equal(await get(), undefined);
    assert.equal(
      (await db.query('SELECT sid FROM "Session" WHERE sid = $1', [sid]))
        .rowCount,
      0,
    );
  } finally {
    await db.query('DELETE FROM "Session" WHERE sid = $1', [sid]);
    await db.end();
    if (!firstClosed) await first.close();
    await second?.close();
  }
});
