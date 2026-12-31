import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { Prisma, PrismaClient } from '@prisma/client';

test('migrations enforce catalogue and order constraints in a separate database', async () => {
  const url = process.env.TEST_DATABASE_URL;
  assert.ok(
    url,
    'Set TEST_DATABASE_URL to a dedicated disposable PostgreSQL database.',
  );
  const target = new URL(url);
  assert.match(
    target.pathname,
    /_test$/,
    'Test database name must end in _test.',
  );
  if (process.env.DATABASE_URL) {
    assert.notEqual(
      target.pathname,
      new URL(process.env.DATABASE_URL).pathname,
    );
  }
  execFileSync(
    process.execPath,
    ['../node_modules/prisma/build/index.js', 'migrate', 'deploy'],
    {
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'inherit',
    },
  );
  const db = new PrismaClient({ datasourceUrl: url });
  const suffix = randomUUID();
  try {
    // A deliberately rolled-back transaction leaves no fixtures in the test database.
    await assert.rejects(
      db.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email: `${suffix}@example.test`,
            passwordHash: 'synthetic-hash',
            name: 'Test Customer',
          },
        });
        const category = await tx.category.create({
          data: { name: 'Test', slug: suffix },
        });
        const product = await tx.product.create({
          data: {
            categoryId: category.id,
            slug: suffix,
            name: 'Test Product',
            description: 'Synthetic',
            imageUrls: ['/test.svg'],
            priceMinor: 100,
            stock: 2,
          },
        });
        const order = await tx.order.create({
          data: {
            userId: user.id,
            shippingAddress: { name: 'Test', city: 'Test City' },
            subtotalMinor: 100,
            shippingMinor: 20,
            totalMinor: 120,
            checkoutToken: suffix,
            items: {
              create: {
                productId: product.id,
                productName: product.name,
                unitPriceMinor: 100,
                quantity: 1,
              },
            },
          },
        });
        await tx.product.update({
          where: { id: product.id },
          data: { active: false, name: 'Changed', priceMinor: 200 },
        });
        const item = await tx.orderItem.findUniqueOrThrow({
          where: {
            orderId_productId: { orderId: order.id, productId: product.id },
          },
        });
        assert.equal(item.productName, 'Test Product');
        assert.equal(item.unitPriceMinor, 100);
        assert.equal(order.paymentMode, 'DEMO');
        assert.equal(order.paymentStatus, 'DEMO_PAID');
        assert.equal(order.status, 'PLACED');
        const invalid: [string, string | string[], string][] = [
          [
            `UPDATE "Product" SET stock = -1`,
            '23514',
            'Product_stock_nonnegative',
          ],
          [
            `UPDATE "Product" SET "priceMinor" = -1`,
            '23514',
            'Product_priceMinor_nonnegative',
          ],
          [
            `UPDATE "OrderItem" SET quantity = 0`,
            '23514',
            'OrderItem_quantity_positive',
          ],
          [
            `UPDATE "OrderItem" SET "unitPriceMinor" = -1`,
            '23514',
            'OrderItem_unitPriceMinor_nonnegative',
          ],
          // Keep totals consistent so only the nonnegative constraint rejects these.
          [
            `UPDATE "Order" SET "subtotalMinor" = -1, "shippingMinor" = 20, "totalMinor" = 19`,
            '23514',
            'Order_amounts_nonnegative',
          ],
          [
            `UPDATE "Order" SET "subtotalMinor" = 100, "shippingMinor" = -1, "totalMinor" = 99`,
            '23514',
            'Order_amounts_nonnegative',
          ],
          [
            `UPDATE "Order" SET "subtotalMinor" = -1, "shippingMinor" = 0, "totalMinor" = -1`,
            '23514',
            'Order_amounts_nonnegative',
          ],
          [
            `UPDATE "Order" SET "totalMinor" = 121`,
            '23514',
            'Order_total_consistent',
          ],
          [`UPDATE "Order" SET status = 'CANCELLED'`, '22P02', 'OrderStatus'],
          [`UPDATE "Order" SET "paymentMode" = 'LIVE'`, '22P02', 'PaymentMode'],
          [
            `UPDATE "Order" SET "paymentStatus" = 'PAID'`,
            '22P02',
            'PaymentStatus',
          ],
          [`UPDATE "User" SET role = 'OWNER'`, '22P02', 'Role'],
          [
            `UPDATE "Product" SET "categoryId" = '${randomUUID()}'`,
            '23503',
            'Product_categoryId_fkey',
          ],
          [
            `UPDATE "Order" SET "userId" = '${randomUUID()}'`,
            '23503',
            'Order_userId_fkey',
          ],
          [
            `UPDATE "OrderItem" SET "productId" = '${randomUUID()}'`,
            '23503',
            'OrderItem_productId_fkey',
          ],
          [
            `UPDATE "OrderItem" SET "orderId" = '${randomUUID()}'`,
            '23503',
            'OrderItem_orderId_fkey',
          ],
          [
            `DELETE FROM "Product" WHERE id = '${product.id}'`,
            // PostgreSQL 18 distinguishes RESTRICT from other FK violations.
            ['23503', '23001'],
            'OrderItem_productId_fkey',
          ],
          [
            `INSERT INTO "User" (id, email, "passwordHash", name) VALUES ('${randomUUID()}', '${suffix}@example.test', 'synthetic-hash', 'Duplicate')`,
            '23505',
            'Key (email)',
          ],
          [
            `INSERT INTO "Category" (id, name, slug) VALUES ('${randomUUID()}', 'Duplicate', '${suffix}')`,
            '23505',
            'Key (slug)',
          ],
          [
            `INSERT INTO "Product" SELECT '${randomUUID()}', "categoryId", slug, name, description, "imageUrls", "priceMinor", stock, active, "createdAt", "updatedAt" FROM "Product" WHERE id = '${product.id}'`,
            '23505',
            'Key (slug)',
          ],
          [
            `INSERT INTO "Order" SELECT '${randomUUID()}', "userId", "shippingAddress", "subtotalMinor", "shippingMinor", "totalMinor", "paymentMode", "paymentStatus", status, "checkoutToken", "createdAt", "updatedAt" FROM "Order" WHERE id = '${order.id}'`,
            '23505',
            'Key ("checkoutToken")',
          ],
        ];
        // Prisma exposes unique violations as key details rather than constraint names.
        for (const [sql, code, constraintEnumOrKey] of invalid) {
          await tx.$executeRawUnsafe('SAVEPOINT constraint_check');
          await assert.rejects(tx.$executeRawUnsafe(sql), (error: unknown) => {
            assert.ok(
              error instanceof Prisma.PrismaClientKnownRequestError,
              sql,
            );
            assert.equal(error.code, 'P2010', sql);
            assert.ok(
              (Array.isArray(code) ? code : [code]).includes(
                String(error.meta?.code),
              ),
              `${sql}: expected SQLSTATE ${String(code)}, got ${String(error.meta?.code)}`,
            );
            assert.ok(
              String(error.meta?.message).includes(constraintEnumOrKey),
              `${sql}: expected ${constraintEnumOrKey}, got ${String(error.meta?.message)}`,
            );
            return true;
          });
          await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT constraint_check');
        }
        throw new Error('rollback fixtures');
      }),
      /rollback fixtures/,
    );
  } finally {
    await db.$disconnect();
  }
});
