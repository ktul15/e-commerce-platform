import { OrderStatus, Prisma, Role } from '@prisma/client';
import { hash } from 'bcryptjs';
import { DemoSeedInputError } from './seed-safety.js';

export const demoPassword = 'HearthDemo!2026';
export const shippingMinor = 9900; // INR 99, fixed domestic shipping; no tax.
const id = (group: number, index: number) =>
  `00000000-0000-4000-8000-${String(group * 1000 + index).padStart(12, '0')}`;

export const categories = ['Living', 'Dining', 'Bedroom', 'Workspace'].map(
  (name, index) => ({ id: id(1, index), name, slug: name.toLowerCase() }),
);

export const accounts = [
  { name: 'Asha Demo', email: 'asha@example.test', role: Role.CUSTOMER },
  { name: 'Rohan Demo', email: 'rohan@example.test', role: Role.CUSTOMER },
  { name: 'Store Admin', email: 'admin@example.test', role: Role.ADMIN },
].map((account, index) => ({ ...account, id: id(2, index) }));

const catalogue: [string, number, number, string][] = [
  [
    'Terracotta Bud Vase',
    129900,
    18,
    'A warm clay vase for a single stem on a shelf or side table.',
  ],
  [
    'Woven Cushion Cover',
    89900,
    24,
    'Textured cotton in oatmeal, with a concealed zip and a 40 cm square fit.',
  ],
  [
    'Oak Serving Tray',
    179900,
    3,
    'A compact oak tray with raised edges for coffee and quiet evenings.',
  ],
  [
    'Amber Glass Candle',
    69900,
    0,
    'An unscented wax candle in a reusable amber glass vessel.',
  ],
  [
    'Cotton Throw',
    219900,
    12,
    'A soft cotton throw with a fringed edge for the sofa or reading chair.',
  ],
  [
    'Speckled Dinner Plate',
    79900,
    30,
    'A glazed stoneware plate with a speckled finish, 26 cm across.',
  ],
  [
    'Everyday Ceramic Mug',
    59900,
    36,
    'A comfortable-handled ceramic mug for 300 ml of tea or coffee.',
  ],
  [
    'Linen Table Runner',
    149900,
    14,
    'Natural linen brings a relaxed finish to a four-seat dining table.',
  ],
  [
    'Acacia Salad Servers',
    99900,
    4,
    'A pair of smooth acacia wood servers for sharing salads at the table.',
  ],
  [
    'Ribbed Water Glass',
    39900,
    32,
    'A clear 250 ml glass with vertical ribs and a sturdy base.',
  ],
  [
    'Cotton Pillowcase Pair',
    119900,
    20,
    'Two breathable cotton pillowcases in a calm, warm white.',
  ],
  [
    'Bedside Carafe',
    139900,
    9,
    'A clear glass water carafe with a matching tumbler for the bedside.',
  ],
  [
    'Waffle Bedspread',
    349900,
    8,
    'A lightweight cotton bedspread with a tactile waffle weave.',
  ],
  [
    'Felt Storage Basket',
    109900,
    2,
    'A soft-sided felt basket for blankets, books and bedside essentials.',
  ],
  [
    'Sleep Eye Mask',
    49900,
    0,
    'A smooth cotton eye mask with an adjustable elastic strap.',
  ],
  [
    'Cork Desk Mat',
    159900,
    16,
    'A generous cork surface to soften your daily writing and keyboard space.',
  ],
  [
    'Stoneware Pen Cup',
    64900,
    22,
    'A sturdy ceramic cup that keeps pens and small tools within reach.',
  ],
  [
    'Oak Phone Stand',
    89900,
    5,
    'A simple angled oak stand for a phone on the desk.',
  ],
  [
    'Linen Notebook',
    74900,
    28,
    'A linen-covered notebook with 160 plain pages for sketches and notes.',
  ],
  [
    'Brass Paperweight',
    129900,
    7,
    'A rounded brass desk weight with a softly brushed finish.',
  ],
];

export const products = catalogue.map(
  ([name, priceMinor, stock, description], index) => ({
    id: id(3, index),
    categoryId: categories[Math.floor(index / 5)].id,
    slug: name.toLowerCase().replaceAll(' ', '-'),
    name,
    description,
    priceMinor,
    stock, // Remaining stock, already reflecting the historical orders.
    active: index !== 14,
    imageUrls: [`/media/${categories[Math.floor(index / 5)].slug}.svg`],
    createdAt: new Date(Date.UTC(2026, 10, index + 1)),
    updatedAt: new Date('2026-12-01T12:00:00.000Z'),
  }),
);

export const orders = Array.from({ length: 8 }, (_, index) => {
  const selected = [products[index * 2], products[index * 2 + 1]];
  const items = selected.map((product, itemIndex) => ({
    productId: product.id,
    productName: product.name,
    unitPriceMinor: product.priceMinor,
    quantity: itemIndex + 1,
  }));
  const subtotalMinor = items.reduce(
    (sum, item) => sum + item.unitPriceMinor * item.quantity,
    0,
  );
  const customer = accounts[index % 2];
  return {
    id: id(4, index),
    userId: customer.id,
    shippingAddress: {
      name: customer.name,
      email: customer.email,
      phone: '0000000000',
      line1: `${index + 1} Demo Lane`,
      line2: 'Synthetic address — do not deliver',
      city: 'Pune',
      state: 'Maharashtra',
      postalCode: '411001',
      country: 'IN',
    },
    subtotalMinor,
    shippingMinor,
    totalMinor: subtotalMinor + shippingMinor,
    paymentMode: 'DEMO' as const,
    paymentStatus: 'DEMO_PAID' as const,
    status: [OrderStatus.DELIVERED, OrderStatus.SHIPPED, OrderStatus.PLACED][
      index % 3
    ],
    checkoutToken: `demo-checkout-${index + 1}`,
    createdAt: new Date(Date.UTC(2026, 11, index + 1, 12)),
    updatedAt: new Date(Date.UTC(2026, 11, index + 3, 12)),
    items,
  };
});

// Seed only replaces known fixtures. Reset requires confirmation before allowing other rows.
export async function writeDemoData(
  tx: Prisma.TransactionClient,
  reset = false,
) {
  if (!reset) {
    const unexpected = await Promise.all([
      tx.user.count({
        where: { id: { notIn: accounts.map((row) => row.id) } },
      }),
      tx.category.count({
        where: { id: { notIn: categories.map((row) => row.id) } },
      }),
      tx.product.count({
        where: { id: { notIn: products.map((row) => row.id) } },
      }),
      tx.order.count({ where: { id: { notIn: orders.map((row) => row.id) } } }),
    ]);
    if (unexpected.some(Boolean)) {
      throw new DemoSeedInputError(
        'Database contains non-fixture records. Use db:reset only if all data is disposable.',
      );
    }
  }
  await tx.orderItem.deleteMany();
  await tx.order.deleteMany();
  await tx.product.deleteMany();
  await tx.category.deleteMany();
  await tx.user.deleteMany();
  const passwordHash = await hash(demoPassword, 12);
  await tx.user.createMany({
    data: accounts.map((account) => ({ ...account, passwordHash })),
  });
  await tx.category.createMany({ data: categories });
  await tx.product.createMany({ data: products });
  for (const { items, ...order } of orders) {
    await tx.order.create({ data: { ...order, items: { create: items } } });
  }
}
