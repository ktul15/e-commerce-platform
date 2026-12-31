import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { Prisma, PrismaClient } from '@prisma/client';
import { compare, getRounds } from 'bcryptjs';
import {
  accounts,
  demoPassword,
  products,
  shippingMinor,
  writeDemoData,
} from './demo-data.js';
import {
  DemoSeedInputError,
  demoDatabaseTarget,
  testDatabaseTarget,
} from './seed-safety.js';

test('seed/reset rejects unsafe targets before connecting', () => {
  const local = 'postgresql://demo@127.0.0.1:5432/hearth_home?schema=public';
  assert.equal(demoDatabaseTarget(local, 'development'), 'hearth_home');
  assert.equal(
    demoDatabaseTarget('postgres://demo@localhost/store_demo', 'test'),
    'store_demo',
  );
  for (const [url, env] of [
    [undefined, 'development'],
    [local, 'production'],
    [local, 'staging'],
    [local.replace('127.0.0.1', 'db.example.test'), 'development'],
    [local.replace('hearth_home', 'postgres'), 'development'],
    [local.replace('public', 'private'), 'development'],
    [local + '&host=remote.example.test', 'development'],
  ]) {
    assert.throws(() => demoDatabaseTarget(url, env));
  }
});

test('test database separation rejects percent-encoded aliases', () => {
  const plain = 'postgresql://demo@127.0.0.1/hearth_home_test';
  const encoded = plain.replace('hearth_home', 'hearth%5fhome');
  for (const [testUrl, developmentUrl] of [
    [plain, encoded],
    [encoded, plain],
  ]) {
    assert.throws(
      () => testDatabaseTarget(testUrl, developmentUrl),
      /must differ/,
    );
  }
  assert.equal(
    testDatabaseTarget(encoded, plain.replace('home_test', 'home_demo')),
    'hearth_home_test',
  );
  assert.throws(
    () => testDatabaseTarget(plain.replace('_test', '_demo'), undefined),
    /must end in _test/,
  );
});

test('CLI displays safe validation reasons and hides unexpected connection errors', () => {
  for (const scenario of [
    {
      args: ['--unknown'],
      url: 'postgresql://demo:private-marker@127.0.0.1:1/hearth_home',
      reason: /Usage: seed.ts/,
    },
    {
      args: [],
      url: 'postgresql://demo:private-marker@remote.example.test/hearth_home',
      reason: /Use a loopback PostgreSQL database/,
    },
    {
      args: [],
      url: 'postgresql://demo:private-marker@127.0.0.1:1/hearth_home',
      reason: /Seed\/reset failed or was cancelled/,
    },
  ]) {
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', 'prisma/seed.ts', ...scenario.args],
      {
        encoding: 'utf8',
        timeout: 10000,
        env: {
          ...process.env,
          DATABASE_URL: scenario.url,
          NODE_ENV: 'development',
        },
      },
    );
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(result.stderr, scenario.reason);
    assert.doesNotMatch(result.stderr, /private-marker/);
  }
});

test('reset cancels on a mismatched answer or closed input before connecting', () => {
  for (const input of ['no\n', '']) {
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', 'prisma/seed.ts', '--reset'],
      {
        input,
        encoding: 'utf8',
        timeout: 5000,
        env: {
          ...process.env,
          DATABASE_URL: 'postgresql://demo@127.0.0.1:1/hearth_home',
          NODE_ENV: 'development',
        },
      },
    );
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /Type "reset hearth_home"/);
    assert.match(result.stderr, /Reset cancelled; no data changed/);
  }
});

test('demo fixtures repeat predictably, protect other data and roll back atomically', async () => {
  const url = process.env.TEST_DATABASE_URL;
  assert.ok(
    url,
    'Set TEST_DATABASE_URL to a dedicated disposable PostgreSQL database.',
  );
  testDatabaseTarget(url, process.env.DATABASE_URL);
  execFileSync(
    process.execPath,
    ['../node_modules/prisma/build/index.js', 'migrate', 'deploy'],
    {
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'inherit',
    },
  );
  const db = new PrismaClient({ datasourceUrl: url });
  const snapshot = async (tx: Prisma.TransactionClient) => ({
    users: await tx.user.findMany({
      select: { id: true, name: true, email: true, role: true },
      orderBy: { id: 'asc' },
    }),
    categories: await tx.category.findMany({ orderBy: { id: 'asc' } }),
    products: await tx.product.findMany({ orderBy: { id: 'asc' } }),
    orders: await tx.order.findMany({
      orderBy: { id: 'asc' },
      include: { items: { orderBy: { productId: 'asc' } } },
    }),
  });
  try {
    const before = await snapshot(db);
    await assert.rejects(
      db.$transaction(
        async (tx) => {
          // Only the dedicated test database is used; all changes below are rolled back.
          await writeDemoData(tx, true);
          const first = await snapshot(tx);
          assert.equal(first.users.length, 3);
          assert.equal(
            first.users.filter((user) => user.role === 'CUSTOMER').length,
            2,
          );
          assert.equal(
            first.users.filter((user) => user.role === 'ADMIN').length,
            1,
          );
          assert.equal(first.categories.length, 4);
          assert.equal(first.products.length, 20);
          assert.equal(first.orders.length, 8);
          for (const category of first.categories) {
            assert.equal(
              first.products.filter(
                (product) => product.categoryId === category.id,
              ).length,
              5,
            );
          }
          assert.equal(
            new Set(first.orders.map((order) => order.status)).size,
            3,
          );
          assert.ok(first.products.some((product) => !product.active));
          assert.ok(
            first.products.some(
              (product) => product.active && product.stock === 0,
            ),
          );
          assert.ok(
            first.products.some(
              (product) =>
                product.active && product.stock > 0 && product.stock < 5,
            ),
          );
          for (const product of first.products) {
            assert.ok(
              product.imageUrls.length >= 1 && product.imageUrls.length <= 3,
            );
            for (const image of product.imageUrls) {
              assert.ok(
                existsSync(
                  new URL(`../../client/public${image}`, import.meta.url),
                ),
              );
            }
          }
          for (const user of await tx.user.findMany()) {
            assert.notEqual(user.passwordHash, demoPassword);
            assert.equal(getRounds(user.passwordHash), 12);
            assert.ok(await compare(demoPassword, user.passwordHash));
          }
          for (const order of first.orders) {
            assert.equal(order.paymentMode, 'DEMO');
            assert.equal(order.paymentStatus, 'DEMO_PAID');
            assert.equal(order.shippingMinor, shippingMinor);
            assert.equal(
              order.subtotalMinor,
              order.items.reduce(
                (sum, item) => sum + item.quantity * item.unitPriceMinor,
                0,
              ),
            );
            assert.equal(order.totalMinor, order.subtotalMinor + shippingMinor);
            assert.equal(
              first.users.find((user) => user.id === order.userId)?.role,
              'CUSTOMER',
            );
          }
          await tx.product.update({
            where: { id: products[0].id },
            data: { stock: 1, name: 'Edited demo' },
          });
          await writeDemoData(tx);
          assert.deepEqual(await snapshot(tx), first);
          await tx.user.create({
            data: {
              email: 'unrelated@example.test',
              name: 'Other',
              passwordHash: 'synthetic',
            },
          });
          await assert.rejects(writeDemoData(tx), (error: unknown) => {
            assert.ok(error instanceof DemoSeedInputError);
            assert.match(error.message, /non-fixture records/);
            return true;
          });
          assert.equal(await tx.user.count(), 4);
          await writeDemoData(tx, true);
          assert.deepEqual(await snapshot(tx), first);
          assert.equal(
            (await tx.user.findUniqueOrThrow({ where: { id: accounts[0].id } }))
              .email,
            'asha@example.test',
          );
          throw new Error('rollback seed fixtures');
        },
        { timeout: 30000 },
      ),
      /rollback seed fixtures/,
    );
    assert.deepEqual(await snapshot(db), before);
  } finally {
    await db.$disconnect();
  }
});
