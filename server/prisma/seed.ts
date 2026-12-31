import { PrismaClient } from '@prisma/client';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { writeDemoData } from './demo-data.js';
import { DemoSeedInputError, demoDatabaseTarget } from './seed-safety.js';

async function main() {
  const database = demoDatabaseTarget(
    process.env.DATABASE_URL,
    process.env.NODE_ENV,
  );
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--reset') || args.length > 1) {
    throw new DemoSeedInputError('Usage: seed.ts [--reset]');
  }
  const reset = args.includes('--reset');
  if (reset) {
    const prompt = createInterface({ input: stdin, output: stdout });
    try {
      stdout.write(
        `Delete ALL application data in ${database} and restore demo fixtures? Type "reset ${database}": `,
      );
      let answer: string | undefined;
      for await (const line of prompt) {
        answer = line;
        break;
      }
      if (answer !== `reset ${database}`)
        throw new DemoSeedInputError('Reset cancelled; no data changed.');
    } finally {
      prompt.close();
    }
  }
  const db = new PrismaClient();
  try {
    await db.$transaction((tx) => writeDemoData(tx, reset), {
      isolationLevel: 'Serializable',
      timeout: 30000,
    });
    console.log(
      `Demo fixtures restored in ${database}: 3 users, 4 categories, 20 products, 8 orders. Payments are simulated.`,
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Avoid printing Prisma errors/connection strings, which may contain credentials.
  if (error instanceof DemoSeedInputError) {
    console.error(error.message);
  } else {
    console.error(
      'Seed/reset failed or was cancelled. Check the local DATABASE_URL, environment, migrations and disposable-data requirements in README.md. No partial fixture changes were committed.',
    );
  }
  process.exitCode = 1;
});
