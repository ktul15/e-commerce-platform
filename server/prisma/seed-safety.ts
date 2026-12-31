export class DemoSeedInputError extends Error {}

export function demoDatabaseTarget(
  url: string | undefined,
  nodeEnv: string | undefined,
) {
  if (nodeEnv && !['development', 'test'].includes(nodeEnv)) {
    throw new DemoSeedInputError(
      'Demo seed/reset is restricted to development or test environments.',
    );
  }
  if (!url)
    throw new DemoSeedInputError(
      'Set DATABASE_URL to a disposable local demo database.',
    );
  const target = new URL(url);
  const database = decodeURIComponent(target.pathname.slice(1));
  if (
    !['postgresql:', 'postgres:'].includes(target.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) ||
    !/^(hearth_home|[a-zA-Z0-9_]+_(demo|test))$/.test(database) ||
    [...target.searchParams.keys()].some((key) => key !== 'schema') ||
    (target.searchParams.has('schema') &&
      target.searchParams.get('schema') !== 'public')
  ) {
    throw new DemoSeedInputError(
      'Use a loopback PostgreSQL database named hearth_home, *_demo or *_test, with only schema=public as an optional query parameter.',
    );
  }
  return database;
}

export function testDatabaseTarget(
  testUrl: string | undefined,
  developmentUrl: string | undefined,
) {
  const database = demoDatabaseTarget(testUrl, 'test');
  if (!database.endsWith('_test')) {
    throw new DemoSeedInputError('Test database name must end in _test.');
  }
  if (
    developmentUrl &&
    database === decodeURIComponent(new URL(developmentUrl).pathname.slice(1))
  ) {
    throw new DemoSeedInputError(
      'Test database must differ from the development database.',
    );
  }
  return database;
}
